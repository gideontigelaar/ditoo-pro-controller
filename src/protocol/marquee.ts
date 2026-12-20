import { GLYPH_HEIGHT, glyphColumns } from '../format/font.js';
import type { RgbColor } from '../format/frame.js';
import { Command } from './command.js';
import { assertIntRange, assertUint8, encodePacket } from './packet.js';

/** Characters in one marquee. */
export const MAX_MARQUEE_LENGTH = 255;

export interface MarqueeOptions {
  /** White by default. */
  readonly color?: RgbColor;
  /** 1 is slow, 30 is fast. */
  readonly speed?: number;
}

const le16 = (value: number) => [value & 0xff, value >> 8];

// A 16x16 glyph: the 5x7 font at double size, a 16-bit column each.
const glyph = (char: string): number[] => {
  const columns = glyphColumns(char);
  const cells = new Array<number>(16).fill(0);
  const left = Math.floor((16 - 2 * columns.length) / 2);

  columns.forEach((bits, x) => {
    let column = 0;

    for (let y = 0; y < GLYPH_HEIGHT; y++) {
      if (bits & (1 << y)) {
        column |= 3 << (2 * y + 1);
      }
    }

    cells[left + 2 * x] = column;
    cells[left + 2 * x + 1] = column;
  });

  return cells.flatMap(le16);
};

// Frame n with a palette, or without one after the first.
const frame = (index: number, body: number[]) => {
  const data = [0xaa, ...le16(body.length + 3), ...body];
  return new Uint8Array([...le16(index), ...le16(data.length), ...data]);
};

/**
 * Text the speaker scrolls by itself, until another screen shows.
 * The background is black, the text takes palette entries 127 and up.
 */
export const encodeMarqueePackets = (text: string, options: MarqueeOptions = {}): Uint8Array[] => {
  const { color = [255, 255, 255], speed = 15 } = options;
  color.forEach((channel, i) => assertUint8(channel, `color[${i}]`));
  assertIntRange(speed, 1, 30, 'speed');

  // One UTF-16 unit a character, so emoji and the like become spaces.
  const chars = [...text].map((char) => ((char.codePointAt(0) ?? 0) > 0xffff ? ' ' : char));
  assertIntRange(chars.length, 1, MAX_MARQUEE_LENGTH, 'text length');
  const units = chars.map((char) => char.charCodeAt(0));

  const palette = [...new Array<RgbColor>(127).fill([0, 0, 0]), ...new Array<RgbColor>(129).fill(color)].flat();
  const pixels = new Array<number>(256).fill(0);
  const packets = [
    encodePacket(Command.Marquee, new Uint8Array([1])),
    encodePacket(Command.MarqueeText, new Uint8Array([0, speed])),
    encodePacket(Command.MarqueeFrame, frame(0, [0x43, 0, 0, 0, ...palette, ...pixels])),
  ];

  for (let offset = 0; offset <= chars.length; offset += 5) {
    const part = chars.slice(offset, offset + 5);
    const glyphs = part.flatMap((char, i) => [...le16(units[offset + i] ?? 0), ...glyph(char)]);
    packets.push(encodePacket(Command.MarqueeFont, new Uint8Array([chars.length, offset, part.length, ...glyphs])));
  }

  packets.push(
    encodePacket(Command.MarqueeText, new Uint8Array([1, chars.length, ...units.flatMap(le16)])),
    encodePacket(Command.MarqueeFrame, frame(1, [0x43, 0, 1, 0, ...pixels])),
  );
  return packets;
};
