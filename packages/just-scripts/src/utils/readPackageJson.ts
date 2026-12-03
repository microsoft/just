import fs from 'fs';
import path from 'path';
import type { PackageJson } from '../interfaces/PackageJson';

/**
 * Reads and parses the package.json file from the given folder.
 * @param folderPath The folder path to look for a package.json in.
 * @returns The parsed file contents, or undefined if the file doesn't exist.
 */
export function readPackageJson(folderPath: string): PackageJson | undefined {
  const packageJsonPath = path.join(folderPath, 'package.json');
  try {
    return (JSON.parse(fs.readFileSync(packageJsonPath, 'utf8').replace(/^\uFEFF/, '')) as PackageJson) || undefined;
  } catch {
    return undefined;
  }
}
