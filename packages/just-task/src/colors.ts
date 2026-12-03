import { styleText } from 'util';
import supportsColor from 'supports-color';

/** Preserve nested task colors and multiline error output when applying native styles. */
export function colorize(format: Parameters<typeof styleText>[0], text: string): string {
  if (!supportsColor.stdout || !text) {
    return text;
  }

  const [opening, closing] = styleText(format, '\0', { validateStream: false }).split('\0');
  const content = text.replaceAll(closing, closing + opening).replace(/\r?\n/g, newline => closing + newline + opening);

  return opening + content + closing;
}
