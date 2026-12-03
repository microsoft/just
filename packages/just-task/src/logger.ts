import parser from 'yargs-parser';
import { colorize } from './colors';

const argv = parser(process.argv.slice(2));

function logInternal(method: 'info' | 'warn' | 'error', symbol: string, ...args: unknown[]) {
  const now = new Date();
  const timestamp = colorize('gray', `[${now.toLocaleTimeString()}]`);

  console[method](timestamp, symbol, ...args);
}

const markers: { [marker: string]: [number, number] } = {};

export function mark(marker: string): void {
  markers[marker] = process.hrtime();
}

function getDeltaAndClearMark(marker: string): [number, number] | null {
  if (markers[marker]) {
    const delta = process.hrtime(markers[marker]);
    delete markers[marker];
    return delta;
  }

  return null;
}

export interface Logger {
  /** Whether verbose logging is enabled. Default false unless --verbose arg is given. */
  enableVerbose: boolean;
  /** Log to `console.info` with a timestamp, but only if verbose logging is enabled. */
  verbose(...args: unknown[]): void;
  /** Log to `console.info` with a timestamp. */
  info(...args: unknown[]): void;
  /** Log to `console.warn` with a timestamp. */
  warn(...args: unknown[]): void;
  /** Log to `console.error` with a timestamp. */
  error(...args: unknown[]): void;
  /** Log perf marker data to `consold.info` with timestamp, only if verbose is enabled */
  perf(marker: string, ...args: unknown[]): void;
}

const emptySquare = '\u25a1';
const square = '\u25a0';
const triangle = '\u25b2';

export const logger: Logger = {
  enableVerbose: !!argv.verbose,

  verbose(...args: unknown[]) {
    if (logger.enableVerbose) {
      logInternal('info', colorize('gray', emptySquare), ...args);
    }
  },

  info(...args: unknown[]) {
    logInternal('info', colorize('green', square), ...args);
  },

  warn(...args: unknown[]) {
    logInternal('warn', colorize('yellow', triangle), ...args);
  },

  error(...args: unknown[]) {
    logInternal('error', colorize('redBright', 'x'), ...args);
  },

  perf(marker: string, ...args: unknown[]) {
    if (logger.enableVerbose) {
      const delta = getDeltaAndClearMark(marker);

      if (delta) {
        const ns = delta[0] * 1e9 + delta[1];
        const deltaMsg = `${ns / 1e9}s`;
        logInternal(
          'info',
          colorize('cyan', square),
          `mark(${colorize('cyanBright', marker)}): took ${colorize('cyanBright', deltaMsg)}`,
          ...args,
        );
      }
    }
  },
};
