import { globSync, hasMagic } from 'glob';
import fs from 'fs';
import path from 'path';
import { pipeline } from 'stream/promises';
import type { TaskFunction } from 'just-task';
import { logger } from 'just-task';

export interface CopyTaskOptions {
  /**
   * Paths to copy (can contain glob patterns).
   * Any glob patterns **must** use forward slashes as separators, even on Windows.
   *
   * Each matched file is copied to `dest` at a location mirroring its path relative to the "base"
   * of its pattern. The base is the portion of the pattern up to (but not including) the first
   * segment containing glob magic (`*`, `?`, `[...]`, `{...}`). In other words, only the segments
   * at or after the first magic segment are recreated as directories under `dest`; the literal
   * prefix is not. For example:
   * - `src/a.txt` (literal file) is copied directly into `dest` with no extra directories
   *   (`dest/a.txt`).
   * - `src` (literal directory) is copied recursively, preserving its internal structure under
   *   `dest` (a file `src/sub/a.txt` becomes `dest/sub/a.txt`).
   * - `assets/img/*.png` copies matches directly into `dest` (`dest/a.png`), since the literal
   *   prefix `assets/img` is the base.
   * - `src/* /a.txt` (remove the extra space) keeps the wildcard segment and everything after it,
   *   so `src/sub/a.txt` becomes `dest/sub/a.txt`.
   */
  paths?: string[];
  /** Destination directory */
  dest: string;
  /**
   * Limit on number of simultaneous copying tasks
   * @default 15
   */
  limit?: number;
}

export function copyTask(options: CopyTaskOptions): TaskFunction {
  const { paths, dest, limit = 15 } = options;

  return async function copy() {
    if (!paths?.length) {
      return;
    }

    // On Windows, normalize any literal paths to use forward slashes. This normalization isn't
    // safe for globs because `\` might be present as an escape character.
    const normalizedPaths = paths.map(p => (process.platform === 'win32' && fs.existsSync(p) ? slash(p) : p));

    logger.info(
      `Copying [${normalizedPaths.map(p => path.posix.relative(slash(process.cwd()), p)).join(', ')}] to '${dest}'`,
    );

    fs.mkdirSync(dest, { recursive: true });

    // Source/destination pairs for all files to copy, collected before starting any copies
    const filesToCopy: { src: string; dest: string }[] = [];

    for (const copyPath of normalizedPaths) {
      helper(copyPath, getBasePath(copyPath));
    }

    // p-limit is ESM and must be async imported from CJS
    const pLimit = (await import('p-limit')).default;
    const limiter = pLimit(limit);

    await Promise.all(
      filesToCopy.map(({ src, dest: destPath }) =>
        limiter(async () => {
          fs.mkdirSync(path.dirname(destPath), { recursive: true });

          // Use `pipeline` rather than wiring up `pipe`/`end`/`error` manually: it resolves only
          // after the destination has been fully flushed and closed (not merely when the source
          // finishes reading), and destroys both streams on error so no file descriptors or
          // partial destination files are leaked.
          await pipeline(fs.createReadStream(src), fs.createWriteStream(destPath));
        }),
      ),
    );

    function helper(srcGlob: string, basePath: string) {
      // Return absolute paths to ensure path.relative(basePath, matchedPath) works
      const matches = globSync(srcGlob, { absolute: true });

      // A globstar (`**`) pattern already matches every descendant file, so its matched directories
      // don't need to be expanded. Recursing into them would re-glob and re-enqueue files the
      // pattern already matched, producing duplicate copy tasks that race to write the same
      // destination. Only non-recursive patterns need their matched directories expanded.
      const isRecursive = srcGlob.split('/').includes('**');

      for (const matchedPath of matches) {
        const stat = fs.statSync(matchedPath);
        if (stat.isDirectory()) {
          if (!isRecursive) {
            // As of glob v8, `\` is only an escape character in patterns, never a path separator.
            // On Windows, glob returns matches with `\` separators, so build the recursive pattern
            // with `/` to avoid producing a pattern where the separators are treated as escapes.
            helper(`${slash(matchedPath)}/**/*`, basePath);
          }
          continue;
        }

        const relativePath = path.relative(basePath, matchedPath);

        filesToCopy.push({ src: matchedPath, dest: path.join(dest, relativePath) });
      }
    }
  };
}

/**
 * Get the base path for a pattern or path. To preserve previous behavior, the base is defined as
 * the portion of the path up to the first segment containing glob magic, or its parent if that
 * segment is a file.
 *
 * @param pattern MUST use forward slashes for path separators
 * @returns absolute path (with OS separators)
 */
function getBasePath(pattern: string) {
  // Previously this used path.resolve(pattern) which would cause issues with backslashes
  // used as escape chars. This logic accomplishes the same goal.
  const parts = path.isAbsolute(pattern)
    ? pattern.split('/')
    : [...process.cwd().split(path.sep), ...pattern.split('/')];
  const basePathParts: string[] = [];

  for (const part of parts) {
    // Stop at the first segment containing glob magic (`*`, `?`, `[...]`, `{...}`). Checking for
    // magic per-segment (rather than just a leading `*`) ensures patterns like `dir/file*.txt`
    // resolve their base to `dir`, so matched files land directly in `dest` instead of escaping it.
    if (hasMagic(part, { magicalBraces: true })) {
      break;
    }
    basePathParts.push(part);
  }

  const basePath = basePathParts.join(path.sep);

  if (fs.existsSync(basePath)) {
    const stat = fs.statSync(basePath);

    if (!stat.isDirectory()) {
      return path.dirname(basePath);
    }
  }

  return basePath;
}

/** replace backslashes with forward slashes */
function slash(str: string) {
  return str.replace(/\\/g, '/');
}
