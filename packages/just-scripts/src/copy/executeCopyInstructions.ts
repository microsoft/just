import path from 'path';
import fs from 'fs';
import fsPromises from 'fs/promises';
import type { CopyInstruction, CopyConfig } from './CopyInstruction';
import { arrayify } from '../arrayUtils/arrayify';

/**
 * Function containing the core code for the copy task with a given config.
 */
export async function executeCopyInstructions(config: CopyConfig | undefined): Promise<void> {
  if (config && config.copyInstructions) {
    validateConfig(config.copyInstructions);
    await createDirectories(config.copyInstructions);
    await Promise.all(config.copyInstructions.map(executeSingleCopyInstruction));
  }
}

function validateConfig(copyInstructions: CopyInstruction[]) {
  copyInstructions.forEach(instr => {
    if (instr.symlink && Array.isArray(instr.sourceFilePath) && instr.sourceFilePath.length > 1) {
      throw new Error('Multiple source files cannot be specified when making a symlink');
    }
  });
}

function createDirectories(copyInstructions: CopyInstruction[]) {
  const directories = new Set(copyInstructions.map(instruction => path.dirname(instruction.destinationFilePath)));
  return Promise.all([...directories].map(directory => fsPromises.mkdir(directory, { recursive: true })));
}

async function executeSingleCopyInstruction(copyInstruction: CopyInstruction) {
  const sourceFileNames = arrayify(copyInstruction.sourceFilePath);

  // source and dest are 1-to-1?  perform binary copy or symlink as desired.
  if (sourceFileNames.length === 1) {
    if (copyInstruction.symlink) {
      return ensureSymlink(path.resolve(sourceFileNames[0]), copyInstruction.destinationFilePath);
    }
    return fsPromises.cp(sourceFileNames[0], copyInstruction.destinationFilePath, {
      recursive: true,
      verbatimSymlinks: true,
      filter: shouldCopy,
    });
  }

  // perform text merge operation.
  const sourceFiles = await Promise.all(sourceFileNames.map(fileName => fsPromises.readFile(fileName)));
  return fsPromises.writeFile(copyInstruction.destinationFilePath, sourceFiles.join('\n'));
}

/**
 * Preserve repeat-copy behavior previously handled by `fs-extra.copy()`. Native `cp` can reject unchanged
 * absolute directory symlinks or try to stat dangling targets. Skip matching links, but let `cp` reject self-copies.
 */
function shouldCopy(source: string, destination: string): boolean {
  const sourceStat = fs.lstatSync(source, { bigint: true });
  if (!sourceStat.isSymbolicLink()) {
    return true;
  }

  try {
    const destinationStat = fs.lstatSync(destination, { bigint: true });
    if (
      !destinationStat.isSymbolicLink() ||
      (sourceStat.dev === destinationStat.dev && sourceStat.ino === destinationStat.ino)
    ) {
      return true;
    }

    const sourceTarget = fs.readlinkSync(source);
    const destinationTarget = fs.readlinkSync(destination);
    return sourceTarget !== destinationTarget;
    // Removed as replaced by the above synchronous calls
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
    return true;
  }
}

/**
 * Reproduce `fs-extra.ensureSymlink()`: accept an existing symlink to the same target, reject conflicts,
 * and select the file/directory link type for Windows.
 */
async function ensureSymlink(source: string, destination: string): Promise<void> {
  try {
    if (fs.lstatSync(destination).isSymbolicLink()) {
      const sourceStat = fs.statSync(source, { bigint: true });
      const destinationStat = fs.statSync(destination, { bigint: true });
      if (sourceStat.dev === destinationStat.dev && sourceStat.ino === destinationStat.ino) {
        return;
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
  }

  const sourceStat = fs.lstatSync(source);
  await fsPromises.symlink(source, destination, sourceStat.isDirectory() ? 'dir' : 'file');
}
