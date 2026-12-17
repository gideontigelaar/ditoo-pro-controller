import { assertUint8 } from '../protocol/packet.js';

// Frame: aa, length (LE16), time in ms (LE16), palette flag, color count, new colors, then
// palette indices packed LSB first. With the flag set, the previous palette is extended.

export const FRAME_HEADER_MAGIC = 0xaa;
export const FRAME_HEADER_SIZE = 7;
export const MATRIX_WIDTH = 16;
export const MATRIX_HEIGHT = 16;
export const PIXEL_COUNT = MATRIX_WIDTH * MATRIX_HEIGHT;
// With 256 the count byte wraps to 0, and the speaker shows scattered pixels.
export const MAX_FRAME_COLORS = 255;

export type RgbColor = readonly [number, number, number];

export interface FrameHeader {
  readonly length: number;
  readonly timeMs: number;
  readonly reusePalette: boolean;
  readonly colorCount: number;
}

export interface Frame {
  readonly timeMs: number;
  readonly reusePalette: boolean;
  readonly palette: readonly RgbColor[];
  readonly localPalette: readonly RgbColor[];
  readonly pixels: Uint8Array;
}

export interface FrameInput {
  readonly timeMs: number;
  readonly reusePalette: boolean;
  readonly localPalette: readonly RgbColor[];
  readonly pixels: Uint8Array;
}

export interface DecodedFrame {
  readonly frame: Frame;
  readonly nextOffset: number;
}

const assertUint16 = (value: number, label: string): void => {
  if (!Number.isInteger(value) || value < 0 || value > 0xffff) {
    throw new RangeError(`${label} must be an integer between 0 and 65535, got ${value}`);
  }
};

const assertColor = (color: RgbColor, label: string): void => {
  const [r, g, b] = color;
  assertUint8(r, `${label}[0]`);
  assertUint8(g, `${label}[1]`);
  assertUint8(b, `${label}[2]`);
};

const colorKey = (r: number, g: number, b: number): number => (r << 16) | (g << 8) | b;

export const bitsPerPixel = (colorCount: number): number => {
  if (!Number.isInteger(colorCount) || colorCount < 1 || colorCount > 256) {
    throw new RangeError(`colorCount must be an integer between 1 and 256, got ${colorCount}`);
  }

  let bpp = 0;
  let capacity = 1;

  while (capacity < colorCount) {
    bpp += 1;
    capacity <<= 1;
  }

  return bpp;
};

export const encodeFrameHeader = (header: FrameHeader): Uint8Array => {
  assertUint16(header.length, 'length');
  assertUint16(header.timeMs, 'timeMs');
  assertUint8(header.colorCount, 'colorCount');

  const out = new Uint8Array(FRAME_HEADER_SIZE);
  const view = new DataView(out.buffer);
  view.setUint8(0, FRAME_HEADER_MAGIC);
  view.setUint16(1, header.length, true);
  view.setUint16(3, header.timeMs, true);
  view.setUint8(5, header.reusePalette ? 1 : 0);
  view.setUint8(6, header.colorCount);
  return out;
};

export const decodeFrameHeader = (bytes: Uint8Array, offset = 0): FrameHeader => {
  if (bytes.length - offset < FRAME_HEADER_SIZE) {
    throw new Error(`Frame header too short: expected ${FRAME_HEADER_SIZE} bytes, got ${bytes.length - offset}`);
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset + offset, FRAME_HEADER_SIZE);
  const magic = view.getUint8(0);

  if (magic !== FRAME_HEADER_MAGIC) {
    throw new Error(`Invalid frame magic: expected 0x${FRAME_HEADER_MAGIC.toString(16)}, got 0x${magic.toString(16).padStart(2, '0')}`);
  }

  return {
    length: view.getUint16(1, true),
    timeMs: view.getUint16(3, true),
    reusePalette: view.getUint8(5) !== 0,
    colorCount: view.getUint8(6),
  };
};

export const encodePixelData = (pixels: Uint8Array, palette: readonly RgbColor[]): Uint8Array => {
  if (pixels.length !== PIXEL_COUNT * 3) {
    throw new RangeError(`pixels must contain ${PIXEL_COUNT * 3} RGB bytes (16x16), got ${pixels.length}`);
  }

  const bpp = bitsPerPixel(palette.length);
  const paletteIndex = new Map<number, number>();

  for (let i = 0; i < palette.length; i += 1) {
    const color = palette[i];

    if (!color) {
      continue;
    }

    assertColor(color, `palette[${i}]`);
    const key = colorKey(color[0], color[1], color[2]);

    if (!paletteIndex.has(key)) {
      paletteIndex.set(key, i);
    }
  }

  const byteCount = Math.ceil((PIXEL_COUNT * bpp) / 8);
  const out = new Uint8Array(byteCount);
  const pixelView = new DataView(pixels.buffer, pixels.byteOffset, pixels.byteLength);

  let bitBuffer = 0;
  let bitCount = 0;
  let outOffset = 0;

  for (let i = 0; i < PIXEL_COUNT; i += 1) {
    const base = i * 3;
    const r = pixelView.getUint8(base);
    const g = pixelView.getUint8(base + 1);
    const b = pixelView.getUint8(base + 2);
    const index = paletteIndex.get(colorKey(r, g, b));

    if (index === undefined) {
      throw new Error(`Pixel at index ${i} (${r}, ${g}, ${b}) not found in palette`);
    }

    if (bpp === 0) {
      continue;
    }

    bitBuffer |= index << bitCount;
    bitCount += bpp;

    while (bitCount >= 8) {
      out[outOffset] = bitBuffer & 0xff;
      outOffset += 1;
      bitBuffer >>>= 8;
      bitCount -= 8;
    }
  }

  if (bitCount > 0) {
    out[outOffset] = bitBuffer & 0xff;
  }

  return out;
};

export const decodePixelData = (pixelData: Uint8Array, palette: readonly RgbColor[]): Uint8Array => {
  const bpp = bitsPerPixel(palette.length);
  const expectedBytes = Math.ceil((PIXEL_COUNT * bpp) / 8);

  if (pixelData.length < expectedBytes) {
    throw new Error(`Pixel data too short: expected ${expectedBytes} bytes for ${bpp} bpp, got ${pixelData.length}`);
  }

  const out = new Uint8Array(PIXEL_COUNT * 3);
  const dataView = new DataView(pixelData.buffer, pixelData.byteOffset, pixelData.byteLength);
  const mask = (1 << bpp) - 1;

  let bitBuffer = 0;
  let bitCount = 0;
  let inOffset = 0;

  for (let i = 0; i < PIXEL_COUNT; i += 1) {
    let index = 0;

    if (bpp > 0) {
      while (bitCount < bpp) {
        bitBuffer |= dataView.getUint8(inOffset) << bitCount;
        inOffset += 1;
        bitCount += 8;
      }

      index = bitBuffer & mask;
      bitBuffer >>>= bpp;
      bitCount -= bpp;
    }

    const color = palette[index];

    if (!color) {
      throw new Error(`Palette index ${index} out of bounds (palette size ${palette.length})`);
    }

    const base = i * 3;
    out[base] = color[0];
    out[base + 1] = color[1];
    out[base + 2] = color[2];
  }

  return out;
};

// Merges the two closest colors until the palette fits. Only a frame with 256 different pixels needs it.
const limitColors = (pixels: Uint8Array, palette: RgbColor[]): void => {
  while (palette.length > MAX_FRAME_COLORS) {
    let keep = 0;
    let drop = 1;
    let closest = Infinity;

    for (let i = 0; i < palette.length; i += 1) {
      for (let j = i + 1; j < palette.length; j += 1) {
        const [a, b] = [palette[i]!, palette[j]!];
        const distance = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

        if (distance < closest) {
          [keep, drop, closest] = [i, j, distance];
        }
      }
    }

    const [from, to] = [palette[drop]!, palette[keep]!];

    for (let p = 0; p < pixels.length; p += 3) {
      if (pixels[p] === from[0] && pixels[p + 1] === from[1] && pixels[p + 2] === from[2]) {
        pixels.set(to, p);
      }
    }

    palette.splice(drop, 1);
  }
};

export const createFrameFromRgb = (rgb: Uint8Array, timeMs = 0): Frame => {
  assertUint16(timeMs, 'timeMs');

  if (rgb.length !== PIXEL_COUNT * 3) {
    throw new RangeError(`pixels must contain ${PIXEL_COUNT * 3} RGB bytes (16x16), got ${rgb.length}`);
  }

  const pixels = new Uint8Array(rgb);
  const view = new DataView(pixels.buffer, pixels.byteOffset, pixels.byteLength);
  const seen = new Set<number>();
  const localPalette: RgbColor[] = [];

  for (let i = 0; i < PIXEL_COUNT; i += 1) {
    const base = i * 3;
    const r = view.getUint8(base);
    const g = view.getUint8(base + 1);
    const b = view.getUint8(base + 2);
    const key = colorKey(r, g, b);

    if (!seen.has(key)) {
      seen.add(key);
      localPalette.push([r, g, b]);
    }
  }

  limitColors(pixels, localPalette);

  // A second color keeps solid frames at 1 bpp, which every Divoom decoder reads.
  const only = localPalette.length === 1 ? localPalette[0] : undefined;

  if (only) {
    const isBlack = only[0] === 0 && only[1] === 0 && only[2] === 0;
    localPalette.push(isBlack ? [255, 255, 255] : [0, 0, 0]);
  }

  return {
    timeMs,
    reusePalette: false,
    palette: localPalette,
    localPalette,
    pixels,
  };
};

export const encodeFrame = (frame: FrameInput, previousPalette: readonly RgbColor[] = []): Uint8Array => {
  assertUint16(frame.timeMs, 'timeMs');

  if (frame.localPalette.length > 256) {
    throw new RangeError(`localPalette cannot exceed 256 colors, got ${frame.localPalette.length}`);
  }

  if (frame.reusePalette && frame.localPalette.length > 255) {
    throw new RangeError(`localPalette cannot exceed 255 colors when reusePalette is true, got ${frame.localPalette.length}`);
  }

  const effectivePalette = frame.reusePalette ? [...previousPalette, ...frame.localPalette] : [...frame.localPalette];

  const pixelData = encodePixelData(frame.pixels, effectivePalette);
  const length = FRAME_HEADER_SIZE + frame.localPalette.length * 3 + pixelData.length;
  const colorCount = frame.localPalette.length === 256 ? 0 : frame.localPalette.length;

  const header = encodeFrameHeader({
    length,
    timeMs: frame.timeMs,
    reusePalette: frame.reusePalette,
    colorCount,
  });

  const out = new Uint8Array(length);
  out.set(header, 0);

  let pos = FRAME_HEADER_SIZE;

  for (let i = 0; i < frame.localPalette.length; i += 1) {
    const color = frame.localPalette[i];

    if (!color) {
      continue;
    }

    assertColor(color, `localPalette[${i}]`);
    out[pos] = color[0];
    out[pos + 1] = color[1];
    out[pos + 2] = color[2];
    pos += 3;
  }

  out.set(pixelData, pos);
  return out;
};

export const decodeFrame = (bytes: Uint8Array, offset = 0, previousPalette: readonly RgbColor[] = []): DecodedFrame => {
  const header = decodeFrameHeader(bytes, offset);
  const localColorCount = header.colorCount === 0 && !header.reusePalette ? 256 : header.colorCount;

  const paletteStart = offset + FRAME_HEADER_SIZE;
  const paletteEnd = paletteStart + localColorCount * 3;

  if (bytes.length < paletteEnd) {
    throw new Error(`Frame palette truncated: expected ${localColorCount * 3} bytes, got ${bytes.length - paletteStart}`);
  }

  const paletteView = new DataView(bytes.buffer, bytes.byteOffset + paletteStart, localColorCount * 3);
  const localPalette: RgbColor[] = [];

  for (let i = 0; i < localColorCount; i += 1) {
    const base = i * 3;
    localPalette.push([paletteView.getUint8(base), paletteView.getUint8(base + 1), paletteView.getUint8(base + 2)]);
  }

  const palette = header.reusePalette ? [...previousPalette, ...localPalette] : localPalette;
  const bpp = bitsPerPixel(palette.length);
  const pixelDataBytes = Math.ceil((PIXEL_COUNT * bpp) / 8);
  const expectedLength = FRAME_HEADER_SIZE + localColorCount * 3 + pixelDataBytes;

  if (header.length !== expectedLength) {
    throw new Error(`Frame length mismatch: header says ${header.length}, expected ${expectedLength}`);
  }

  const pixelEnd = paletteEnd + pixelDataBytes;

  if (bytes.length < pixelEnd) {
    throw new Error(`Frame pixel data truncated: expected ${pixelDataBytes} bytes, got ${bytes.length - paletteEnd}`);
  }

  const pixels = decodePixelData(bytes.subarray(paletteEnd, pixelEnd), palette);
  return {
    frame: {
      timeMs: header.timeMs,
      reusePalette: header.reusePalette,
      palette,
      localPalette,
      pixels,
    },
    nextOffset: pixelEnd,
  };
};

export const encodeAnimation = (frames: readonly FrameInput[]): Uint8Array => {
  const chunks: Uint8Array[] = [];
  let totalLength = 0;
  let previousPalette: readonly RgbColor[] = [];

  for (const frame of frames) {
    const encoded = encodeFrame(frame, previousPalette);
    chunks.push(encoded);
    totalLength += encoded.length;
    previousPalette = frame.reusePalette ? [...previousPalette, ...frame.localPalette] : frame.localPalette;
  }

  const out = new Uint8Array(totalLength);
  let offset = 0;

  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }

  return out;
};

export const decodeAnimation = (bytes: Uint8Array): Frame[] => {
  const frames: Frame[] = [];
  let offset = 0;

  while (offset < bytes.length) {
    const previous = frames.at(-1);
    const decoded = decodeFrame(bytes, offset, previous ? previous.palette : []);
    frames.push(decoded.frame);
    offset = decoded.nextOffset;
  }

  return frames;
};
