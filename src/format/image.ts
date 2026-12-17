import { PIXEL_COUNT, createFrameFromRgb, encodeAnimation } from './frame.js';
import type { RgbColor } from './frame.js';
import { assertUint8 } from '../protocol/packet.js';

// One frame for a still image; animations default to 10 frames a second.
export const DEFAULT_IMAGE_FRAME_MS = 1000;
export const DEFAULT_ANIMATION_FRAME_MS = 100;

// 16x16 pixels as RGB (768 bytes) or RGBA (1024 bytes), like canvas ImageData.data.
export type PixelData = Uint8Array | Uint8ClampedArray;

export interface ImageFrame {
  readonly pixels: PixelData;
  readonly timeMs?: number;
}

export interface ImageEncodeOptions {
  // For frames without their own time.
  readonly timeMs?: number;
  // For see-through pixels. Black by default, as unlit LEDs are.
  readonly background?: RgbColor;
}

export const rgbaToRgb = (rgba: PixelData, background: RgbColor = [0, 0, 0]): Uint8Array => {
  if (rgba.length !== PIXEL_COUNT * 4) {
    throw new RangeError(`rgba must hold ${PIXEL_COUNT * 4} bytes (16x16 RGBA), got ${rgba.length}`);
  }

  background.forEach((channel, i) => assertUint8(channel, `background[${i}]`));

  const out = new Uint8Array(PIXEL_COUNT * 3);

  for (let i = 0; i < PIXEL_COUNT; i += 1) {
    const alpha = rgba[i * 4 + 3] ?? 255;

    for (let c = 0; c < 3; c += 1) {
      const value = rgba[i * 4 + c] ?? 0;
      out[i * 3 + c] = Math.round((value * alpha + (background[c] ?? 0) * (255 - alpha)) / 255);
    }
  }

  return out;
};

export const toRgb = (pixels: PixelData, background?: RgbColor): Uint8Array => {
  if (pixels.length === PIXEL_COUNT * 4) {
    return rgbaToRgb(pixels, background);
  }

  if (pixels.length === PIXEL_COUNT * 3) {
    return new Uint8Array(pixels);
  }

  throw new RangeError(`pixels must hold ${PIXEL_COUNT * 3} RGB or ${PIXEL_COUNT * 4} RGBA bytes (16x16), got ${pixels.length}`);
};

// A still image as a one-frame animation.
export const encodeImage = (pixels: PixelData, options: ImageEncodeOptions = {}): Uint8Array => {
  const frame = createFrameFromRgb(toRgb(pixels, options.background), options.timeMs ?? DEFAULT_IMAGE_FRAME_MS);
  return encodeAnimation([frame]);
};

// Each frame gets its own palette, which 256 pixels can't overflow.
export const encodeImageAnimation = (frames: readonly (PixelData | ImageFrame)[], options: ImageEncodeOptions = {}): Uint8Array => {
  if (frames.length === 0) {
    throw new RangeError('frames must not be empty');
  }

  const defaultTime = options.timeMs ?? DEFAULT_ANIMATION_FRAME_MS;
  return encodeAnimation(
    frames.map((frame) => {
      const { pixels, timeMs } = ArrayBuffer.isView(frame) ? { pixels: frame, timeMs: undefined } : frame;
      return createFrameFromRgb(toRgb(pixels, options.background), timeMs ?? defaultTime);
    }),
  );
};
