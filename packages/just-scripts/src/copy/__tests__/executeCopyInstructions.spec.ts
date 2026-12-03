import { describe, expect, it, beforeEach, afterEach } from '@jest/globals';
import os from 'os';
import path from 'path';
import fs from 'fs';
import { executeCopyInstructions } from '../executeCopyInstructions';
import type { CopyInstruction } from '../CopyInstruction';

describe('executeCopyInstructions functional tests', () => {
  let testDir: string;
  let sourceDir: string;
  const sourceFile1 = 'sourceFile1';
  const sourceFile2 = 'sourceFile2';
  let sourceFilePath1: string;
  let sourceFilePath2: string;
  const sourceFileContents1 = 'source file contents 1';
  const sourceFileContents2 = 'source file contents 2';
  let destDir: string;
  const destFile = 'destFile';
  let destFilePath: string;

  beforeEach(() => {
    testDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'just-copy-')));
    sourceDir = path.join(testDir, 'sourceDir');
    sourceFilePath1 = path.join(sourceDir, sourceFile1);
    sourceFilePath2 = path.join(sourceDir, sourceFile2);
    destDir = path.join(testDir, 'destDir');
    destFilePath = path.join(destDir, destFile);
    fs.mkdirSync(sourceDir);
    fs.mkdirSync(destDir);
    fs.writeFileSync(sourceFilePath1, sourceFileContents1);
    fs.writeFileSync(sourceFilePath2, sourceFileContents2);
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  it('executes single source copy instructions (symlink)', async () => {
    const copyInstruction: CopyInstruction = {
      sourceFilePath: sourceFilePath1,
      destinationFilePath: destFilePath,
      symlink: true,
    };

    expect(fs.existsSync(destFilePath)).toBeFalsy();

    await executeCopyInstructions({
      copyInstructions: [copyInstruction],
    });

    expect(fs.existsSync(destFilePath)).toBeTruthy();
    expect(fs.lstatSync(destFilePath).isSymbolicLink()).toBeTruthy();
    expect(fs.readFileSync(destFilePath).toString()).toEqual(sourceFileContents1);
  });

  it('executes single source (arrayified) copy instructions (copy)', async () => {
    const copyInstruction: CopyInstruction = {
      sourceFilePath: [sourceFilePath1],
      destinationFilePath: destFilePath,
    };

    expect(fs.existsSync(destFilePath)).toBeFalsy();

    await executeCopyInstructions({
      copyInstructions: [copyInstruction],
    });

    expect(fs.existsSync(destFilePath)).toBeTruthy();
    expect(fs.lstatSync(destFilePath).isSymbolicLink()).toBeFalsy();
    expect(fs.readFileSync(destFilePath).toString()).toEqual(sourceFileContents1);
  });

  it('creates nested destination directories and overwrites existing files', async () => {
    const destinationFilePath = path.join(destDir, 'nested', destFile);
    const config = {
      copyInstructions: [{ sourceFilePath: sourceFilePath1, destinationFilePath }],
    };

    await executeCopyInstructions(config);
    fs.writeFileSync(destinationFilePath, 'old contents');
    await executeCopyInstructions(config);

    expect(fs.readFileSync(destinationFilePath, 'utf8')).toBe(sourceFileContents1);
  });

  it('copies directory contents recursively, including hidden files', async () => {
    fs.mkdirSync(path.join(sourceDir, 'nested'));
    fs.writeFileSync(path.join(sourceDir, 'nested', '.hidden'), 'hidden contents');

    await executeCopyInstructions({
      copyInstructions: [{ sourceFilePath: sourceDir, destinationFilePath: destDir }],
    });

    expect(fs.readFileSync(path.join(destDir, sourceFile1), 'utf8')).toBe(sourceFileContents1);
    expect(fs.readFileSync(path.join(destDir, 'nested', '.hidden'), 'utf8')).toBe('hidden contents');
  });

  it('preserves relative symlink targets when copying a directory', async () => {
    fs.symlinkSync(sourceFile1, path.join(sourceDir, 'link'), 'file');

    await executeCopyInstructions({
      copyInstructions: [{ sourceFilePath: sourceDir, destinationFilePath: destDir }],
    });

    expect(fs.readlinkSync(path.join(destDir, 'link'))).toBe(sourceFile1);
    expect(fs.readFileSync(path.join(destDir, 'link'), 'utf8')).toBe(sourceFileContents1);
  });

  it.each([
    { name: 'absolute directory symlink', isDirectory: true, copyDirectory: false },
    { name: 'absolute directory symlink', isDirectory: true, copyDirectory: true },
    { name: 'dangling symlink', isDirectory: false, copyDirectory: false },
    { name: 'dangling symlink', isDirectory: false, copyDirectory: true },
  ])('allows repeated copies of $name (directory copy: $copyDirectory)', async ({ isDirectory, copyDirectory }) => {
    const sourceLink = path.join(sourceDir, 'link');
    const target = isDirectory ? path.join(testDir, 'target') : 'missing';
    if (isDirectory) {
      fs.mkdirSync(target);
    }
    fs.symlinkSync(target, sourceLink, isDirectory ? 'dir' : 'file');
    const destinationLink = copyDirectory ? path.join(destDir, 'link') : destFilePath;
    const config = {
      copyInstructions: [
        {
          sourceFilePath: copyDirectory ? sourceDir : sourceLink,
          destinationFilePath: copyDirectory ? destDir : destinationLink,
        },
      ],
    };

    await executeCopyInstructions(config);
    await executeCopyInstructions(config);

    expect(fs.lstatSync(destinationLink).isSymbolicLink()).toBe(true);
    expect(fs.readlinkSync(destinationLink)).toBe(target);
  });

  it.each([
    { copyDirectory: false, oldTargetExists: false },
    { copyDirectory: false, oldTargetExists: true },
    { copyDirectory: true, oldTargetExists: false },
    { copyDirectory: true, oldTargetExists: true },
  ])(
    'replaces a changed dangling symlink (directory copy: $copyDirectory, old target exists: $oldTargetExists)',
    async ({ copyDirectory, oldTargetExists }) => {
      const sourceLink = path.join(sourceDir, 'link');
      const oldTarget = oldTargetExists ? sourceFilePath1 : path.join(testDir, 'old-missing-target');
      const newTarget = 'new-missing-target';
      const destinationLink = copyDirectory ? path.join(destDir, 'link') : destFilePath;
      const config = {
        copyInstructions: [
          {
            sourceFilePath: copyDirectory ? sourceDir : sourceLink,
            destinationFilePath: copyDirectory ? destDir : destinationLink,
          },
        ],
      };
      fs.symlinkSync(oldTarget, sourceLink, 'file');
      await executeCopyInstructions(config);
      fs.unlinkSync(sourceLink);
      fs.symlinkSync(newTarget, sourceLink, 'file');

      await executeCopyInstructions(config);

      expect(fs.readlinkSync(sourceLink)).toBe(newTarget);
      expect(fs.readlinkSync(destinationLink)).toBe(newTarget);
    },
  );

  it.each([false, true])('rejects copying a symlink onto itself (target exists: %s)', async targetExists => {
    const sourceLink = path.join(sourceDir, 'link');
    const target = targetExists ? sourceFile1 : 'missing';
    fs.symlinkSync(target, sourceLink, 'file');

    await expect(
      executeCopyInstructions({
        copyInstructions: [{ sourceFilePath: sourceLink, destinationFilePath: sourceLink }],
      }),
    ).rejects.toThrow();
    expect(fs.readlinkSync(sourceLink)).toBe(target);
  });

  it.each([false, true])(
    'rejects copying directory links to overlapping targets (source is parent: %s)',
    async sourceIsParent => {
      const parentTarget = path.join(testDir, 'target');
      const childTarget = path.join(parentTarget, 'child');
      fs.mkdirSync(childTarget, { recursive: true });
      const sourceTarget = sourceIsParent ? parentTarget : childTarget;
      const destinationTarget = sourceIsParent ? childTarget : parentTarget;
      const sourceLink = path.join(sourceDir, 'link');
      fs.symlinkSync(sourceTarget, sourceLink, 'dir');
      fs.symlinkSync(destinationTarget, destFilePath, 'dir');

      await expect(
        executeCopyInstructions({
          copyInstructions: [{ sourceFilePath: sourceLink, destinationFilePath: destFilePath }],
        }),
      ).rejects.toThrow();
      expect(fs.readlinkSync(sourceLink)).toBe(sourceTarget);
      expect(fs.readlinkSync(destFilePath)).toBe(destinationTarget);
    },
  );

  it.each([
    { name: 'file', isDirectory: false },
    { name: 'directory', isDirectory: true },
  ])('allows repeated symlink instructions for a $name', async ({ isDirectory }) => {
    const sourceFilePath = isDirectory ? sourceDir : sourceFilePath1;
    const config = {
      copyInstructions: [{ sourceFilePath, destinationFilePath: destFilePath, symlink: true }],
    };

    await executeCopyInstructions(config);
    await executeCopyInstructions(config);

    expect(fs.lstatSync(destFilePath).isSymbolicLink()).toBe(true);
    expect(fs.realpathSync(destFilePath)).toBe(fs.realpathSync(sourceFilePath));
  });

  it.each([
    { name: 'file', createDestination: () => fs.writeFileSync(destFilePath, 'existing'), expectedCode: 'EEXIST' },
    {
      name: 'directory',
      createDestination: () => fs.mkdirSync(destFilePath),
      expectedCode: process.platform === 'win32' ? 'EPERM' : 'EEXIST',
    },
    {
      name: 'different symlink',
      createDestination: () => fs.symlinkSync(path.resolve(sourceFilePath2), destFilePath, 'file'),
      expectedCode: 'EEXIST',
    },
    {
      name: 'broken symlink',
      createDestination: () => fs.symlinkSync(path.join(testDir, 'missing'), destFilePath, 'file'),
      expectedCode: 'EEXIST',
    },
  ])('rejects a symlink instruction over an existing $name', async ({ createDestination, expectedCode }) => {
    createDestination();

    await expect(
      executeCopyInstructions({
        copyInstructions: [{ sourceFilePath: sourceFilePath1, destinationFilePath: destFilePath, symlink: true }],
      }),
    ).rejects.toMatchObject({ code: expectedCode });
  });

  it.each([false, true])('rejects a missing source (symlink: %s)', async symlink => {
    await expect(
      executeCopyInstructions({
        copyInstructions: [
          { sourceFilePath: path.join(testDir, 'missing'), destinationFilePath: destFilePath, symlink },
        ],
      }),
    ).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('merges output', async () => {
    const copyInstruction: CopyInstruction = {
      sourceFilePath: [sourceFilePath1, sourceFilePath2],
      destinationFilePath: destFilePath,
    };

    const expectedOutput = [sourceFileContents1, sourceFileContents2].join('\n');

    expect(fs.existsSync(destFilePath)).toBeFalsy();

    await executeCopyInstructions({
      copyInstructions: [copyInstruction],
    });

    expect(fs.existsSync(destFilePath)).toBeTruthy();
    expect(fs.lstatSync(destFilePath).isSymbolicLink()).toBeFalsy();
    expect(fs.readFileSync(destFilePath).toString()).toEqual(expectedOutput);
  });

  it('fails to validate merge + symlink copy instruction', async () => {
    const copyInstruction: CopyInstruction = {
      sourceFilePath: [sourceFilePath1, sourceFilePath2],
      destinationFilePath: destFilePath,
      symlink: true,
    };

    const promise = executeCopyInstructions({
      copyInstructions: [copyInstruction],
    });

    await expect(promise).rejects.toThrow();
  });

  /**
   * TODO:
   * Rationalize and document expected executeCopyInstructions behavior.
   * If same source is present twice to same dest file, do we really want output duplicated?
   * Fix / change these tests so that they pass after updating code / documentation on expected behavior.
   */
  // it('does not duplicate output from duplicate source files', async () => {
  //   const copyInstruction = {
  //     sourceFilePath: [sourceFilePath, sourceFilePath],
  //     destinationFilePath: destFilePath
  //   };

  //   expect(fs.existsSync(destFilePath)).toBeFalsy();

  //   await executeCopyInstructions({
  //     copyInstructions: [
  //       copyInstruction
  //     ]
  //   });

  //   expect(fs.existsSync(destFilePath)).toBeTruthy();
  //   expect(fs.readFileSync(destFilePath).toString()).toEqual(sourceFileContents1);
  // });
});

// These tests test scenarios where multiple instructions end up deleting and overwriting the same
// filepath multiple times. They are commented out because they currently fail, generating ENOENT and
// EBUSY exceptions. We may want just to handle these types of conditions eventually, most
// likely by having an optional validation step. Documentation should also be added to executeCopyInstructions
// detailing caution and error scenarios.
// These tests require 'tmp' and '@types/tmp` dev dependencies.
// describe('executeCopyInstructions I/O exception tests', () => {
//   let destDir: DirResult;
//   let sourceFile: FileResult;
//   let sourceNames: string[] = [];

//   beforeEach(() => {
//     // unsafeCleanup will clean up directories even when not empty
//     destDir = dirSync({ unsafeCleanup: true });
//     sourceFile = fileSync();
//   });

//   afterEach(() => {
//     sourceNames.forEach(name => {
//       if (fs.existsSync(name)) {
//         fs.unlinkSync(name);
//       }
//     })
//     destDir.removeCallback();
//     sourceFile.removeCallback();
//   });

//   it('copies duplicate sources to empty dest without generating an exception', async () => {
//     const basename = path.basename(sourceFile.name);
//     const destinationFilePath = path.join(destDir.name, basename);

//     const copyInstruction = {
//       sourceFilePath: sourceFile.name,
//       destinationFilePath
//     };

//     // Unchecked duplicate copy instructions will cause an EBUSY: resource busy or locked
//     // as the copy instructions attempt to write to the same file.
//     await executeCopyInstructions({
//       copyInstructions: Array(100).fill(copyInstruction)
//     });
//   });

//   it('copies duplicate sources to dest with pre-existing file without generating an exception', async () => {
//     const basename = path.basename(sourceFile.name);
//     const destinationFilePath = path.join(destDir.name, basename);

//     const copyInstruction = {
//       sourceFilePath: sourceFile.name,
//       destinationFilePath
//     };

//     // Set up "pre-existing" file in dest first
//     await executeCopyInstructions({
//       copyInstructions: [
//         copyInstruction,
//       ]
//     });

//     // If file already exists, unchecked duplicate copy instructions will attempt to delete the file
//     // when overwriting it, generating an ENOENT: no such file or directory error.
//     await executeCopyInstructions({
//       copyInstructions: Array(100).fill(copyInstruction)
//     });
//   });
// });
