import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import supportsColor from 'supports-color';
import { colorize } from '../colors';

jest.mock('supports-color', () => ({ stdout: false }));

describe('colorize', () => {
  beforeEach(() => {
    jest.replaceProperty(supportsColor, 'stdout', { level: 1, hasBasic: true, has256: false, has16m: false });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('leaves text unchanged when stdout does not support colors', () => {
    jest.replaceProperty(supportsColor, 'stdout', false);
    expect(colorize('red', 'message')).toBe('message');
  });

  it('leaves empty text unchanged', () => {
    expect(colorize('red', '')).toBe('');
  });

  it.each([
    ['gray', '\u001b[90mmessage\u001b[39m'],
    ['green', '\u001b[32mmessage\u001b[39m'],
    ['yellow', '\u001b[33mmessage\u001b[39m'],
    ['redBright', '\u001b[91mmessage\u001b[39m'],
    ['cyan', '\u001b[36mmessage\u001b[39m'],
    ['cyanBright', '\u001b[96mmessage\u001b[39m'],
    ['magentaBright', '\u001b[95mmessage\u001b[39m'],
    ['blueBright', '\u001b[94mmessage\u001b[39m'],
    ['greenBright', '\u001b[92mmessage\u001b[39m'],
    ['yellowBright', '\u001b[93mmessage\u001b[39m'],
    ['red', '\u001b[31mmessage\u001b[39m'],
    ['dim', '\u001b[2mmessage\u001b[22m'],
  ] as const)('preserves %s ANSI codes', (format, expected) => {
    expect(colorize(format, 'message')).toBe(expected);
  });

  it('reopens the outer color after a nested color closes', () => {
    expect(colorize('red', `before ${colorize('cyanBright', 'task')} after`)).toBe(
      '\u001b[31mbefore \u001b[96mtask\u001b[39m\u001b[31m after\u001b[39m',
    );
  });

  it.each(['\n', '\r\n'])('closes and reopens styles around %j line breaks', newline => {
    expect(colorize('yellow', `first${newline}${newline}last${newline}`)).toBe(
      `\u001b[33mfirst\u001b[39m${newline}\u001b[33m\u001b[39m${newline}\u001b[33mlast\u001b[39m${newline}\u001b[33m\u001b[39m`,
    );
  });
});
