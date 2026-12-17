import { GLYPH_HEIGHT, glyphColumns } from './font.js';
import { MATRIX_HEIGHT, MATRIX_WIDTH, PIXEL_COUNT } from './frame.js';
import type { RgbColor } from './frame.js';
import { DEFAULT_IMAGE_FRAME_MS } from './image.js';
import type { ImageFrame } from './image.js';
import { assertIntRange } from '../protocol/packet.js';

export interface TextOptions {
  readonly color?: RgbColor;
  readonly background?: RgbColor;
  /** The top row of the 7-pixel line. Centred by default. */
  readonly y?: number;
  /** Time per pixel of scrolling. */
  readonly timeMs?: number;
  /** Longer text scrolls in bigger steps to stay within this. */
  readonly maxFrames?: number;
}

export const DEFAULT_TEXT_FRAME_MS = 60;
/** Longer animations are untested on the speaker. */
export const DEFAULT_MAX_TEXT_FRAMES = 60;

const LETTER_SPACING = 1;

const layout = (text: string): number[] => {
  const columns: number[] = [];

  for (const char of text) {
    if (columns.length > 0) {
      columns.push(...new Array<number>(LETTER_SPACING).fill(0));
    }

    columns.push(...glyphColumns(char));
  }

  return columns;
};

export const measureText = (text: string): number => layout(text).length;

const draw = (columns: readonly number[], x: number, options: TextOptions): Uint8Array => {
  const color = options.color ?? [255, 255, 255];
  const background = options.background ?? [0, 0, 0];
  const top = options.y ?? Math.floor((MATRIX_HEIGHT - GLYPH_HEIGHT) / 2);
  const pixels = new Uint8Array(PIXEL_COUNT * 3);

  for (let i = 0; i < PIXEL_COUNT; i += 1) {
    pixels.set(background, i * 3);
  }

  columns.forEach((bits, i) => {
    const px = x + i;

    if (px < 0 || px >= MATRIX_WIDTH) {
      return;
    }

    for (let row = 0; row < GLYPH_HEIGHT; row += 1) {
      const py = top + row;

      if (bits & (1 << row) && py >= 0 && py < MATRIX_HEIGHT) {
        pixels.set(color, (py * MATRIX_WIDTH + px) * 3);
      }
    }
  });
  return pixels;
};

/** Short text is centred on one frame; longer text scrolls from right to left. */
export const renderText = (text: string, options: TextOptions = {}): ImageFrame[] => {
  const timeMs = options.timeMs ?? DEFAULT_TEXT_FRAME_MS;
  const maxFrames = options.maxFrames ?? DEFAULT_MAX_TEXT_FRAMES;
  assertIntRange(maxFrames, 1, 0xffff, 'maxFrames');

  if (options.y !== undefined) {
    assertIntRange(options.y, 0, MATRIX_HEIGHT - 1, 'y');
  }

  const columns = layout(text);

  if (columns.length <= MATRIX_WIDTH) {
    return [
      {
        pixels: draw(columns, Math.floor((MATRIX_WIDTH - columns.length) / 2), options),
        timeMs: DEFAULT_IMAGE_FRAME_MS,
      },
    ];
  }

  const distance = MATRIX_WIDTH + columns.length;
  const step = Math.ceil(distance / maxFrames);
  const frames: ImageFrame[] = [];

  for (let x = MATRIX_WIDTH; x > -columns.length; x -= step) {
    frames.push({ pixels: draw(columns, x, options), timeMs: Math.min(timeMs * step, 0xffff) });
  }

  return frames;
};
