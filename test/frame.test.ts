import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  FRAME_HEADER_SIZE,
  MAX_FRAME_COLORS,
  PIXEL_COUNT,
  bitsPerPixel,
  createFrameFromRgb,
  decodeAnimation,
  decodeFrame,
  encodeAnimation,
  encodeFrame,
  encodePixelData,
} from '../dist/index.js';
import type { RgbColor } from '../dist/index.js';

describe('16x16 frame format', () => {
  it('needs 1 to 8 bits a pixel for 1 to 256 colours', () => {
    assert.equal(bitsPerPixel(1), 0);
    assert.equal(bitsPerPixel(2), 1);
    assert.equal(bitsPerPixel(3), 2);
    assert.equal(bitsPerPixel(4), 2);
    assert.equal(bitsPerPixel(5), 3);
    assert.equal(bitsPerPixel(8), 3);
    assert.equal(bitsPerPixel(9), 4);
    assert.equal(bitsPerPixel(16), 4);
    assert.equal(bitsPerPixel(17), 5);
    assert.equal(bitsPerPixel(64), 6);
    assert.equal(bitsPerPixel(128), 7);
    assert.equal(bitsPerPixel(129), 8);
    assert.equal(bitsPerPixel(256), 8);
    assert.throws(() => bitsPerPixel(0));
    assert.throws(() => bitsPerPixel(257));
  });

  it('round-trips a one-colour frame without pixel bytes', () => {
    const pixels = new Uint8Array(PIXEL_COUNT * 3);

    for (let i = 0; i < PIXEL_COUNT; i += 1) {
      pixels[i * 3] = 0x10;
      pixels[i * 3 + 1] = 0x20;
      pixels[i * 3 + 2] = 0x30;
    }

    const encoded = encodeFrame({
      timeMs: 100,
      reusePalette: false,
      localPalette: [[0x10, 0x20, 0x30]],
      pixels,
    });
    assert.equal(encoded.length, FRAME_HEADER_SIZE + 3);

    const decoded = decodeFrame(encoded);
    assert.equal(decoded.nextOffset, encoded.length);
    assert.equal(decoded.frame.timeMs, 100);
    assert.equal(decoded.frame.reusePalette, false);
    assert.deepEqual(decoded.frame.localPalette, [[0x10, 0x20, 0x30]]);
    assert.deepEqual(decoded.frame.pixels, pixels);
  });

  it('gives a one-colour image a second colour, so it takes 1 bit a pixel', () => {
    const black = new Uint8Array(PIXEL_COUNT * 3);
    const blackFrame = createFrameFromRgb(black);
    assert.deepEqual(blackFrame.localPalette, [
      [0, 0, 0],
      [255, 255, 255],
    ]);
    const encoded = encodeFrame(blackFrame);
    assert.equal(encoded.length, FRAME_HEADER_SIZE + 2 * 3 + PIXEL_COUNT / 8);
    assert.deepEqual(decodeFrame(encoded).frame.pixels, black);

    const red = new Uint8Array(PIXEL_COUNT * 3);

    for (let i = 0; i < PIXEL_COUNT; i += 1) {
      red[i * 3] = 255;
    }

    assert.deepEqual(createFrameFromRgb(red).localPalette, [
      [255, 0, 0],
      [0, 0, 0],
    ]);
  });

  it('merges the closest colours, so a frame never has 256', () => {
    // Every pixel different, like a full gradient; pixels 0 and 1 are the closest pair.
    const pixels = new Uint8Array(PIXEL_COUNT * 3);

    for (let i = 0; i < PIXEL_COUNT; i += 1) {
      pixels.set([i, 255 - i, (i * 7) % 256], i * 3);
    }

    pixels.set([0, 255, 1], 3);

    const frame = createFrameFromRgb(pixels);
    assert.equal(frame.localPalette.length, MAX_FRAME_COLORS);
    assert.equal(encodeFrame(frame)[6], 255);
    assert.deepEqual([...frame.pixels.subarray(3, 6)], [0, 255, 0]);
    assert.deepEqual(frame.pixels.subarray(6), pixels.subarray(6));
    assert.deepEqual([...pixels.subarray(3, 6)], [0, 255, 1]);
  });

  it('packs 3 bits a pixel from the lowest bit up', () => {
    const palette: RgbColor[] = [
      [0, 0, 0],
      [1, 0, 0],
      [2, 0, 0],
      [3, 0, 0],
      [4, 0, 0],
    ];
    const pixels = new Uint8Array(PIXEL_COUNT * 3);
    // Five colours take 3 bits a pixel. The first three pixels are colours 4, 2 and 1, the rest colour 0.
    pixels[0] = 4;
    pixels[3] = 2;
    pixels[6] = 1;

    const packed = encodePixelData(pixels, palette);
    assert.equal(packed.length, 96);
    // From the lowest bit up: 0b01_010_100 is 0x54, and the top bit of the 1 starts the next byte.
    assert.equal(packed[0], 0x54);
    assert.equal(packed[1], 0x00);

    const encoded = encodeFrame({
      timeMs: 50,
      reusePalette: false,
      localPalette: palette,
      pixels,
    });
    const decoded = decodeFrame(encoded);
    assert.deepEqual(decoded.frame.pixels, pixels);
  });

  it('writes 256 colours as a count of 0 and reads them back', () => {
    // Files can hold 256 colours; only frames made for the speaker stop at 255.
    const pixels = new Uint8Array(PIXEL_COUNT * 3);
    const localPalette: RgbColor[] = [];

    for (let i = 0; i < PIXEL_COUNT; i += 1) {
      const color: RgbColor = [i, 255 - i, (i * 3) & 0xff];
      pixels.set(color, i * 3);
      localPalette.push(color);
    }

    const encoded = encodeFrame({ timeMs: 250, reusePalette: false, localPalette, pixels });
    assert.equal(encoded[6], 0);
    assert.equal(encoded.length, FRAME_HEADER_SIZE + 256 * 3 + 256);

    const decoded = decodeFrame(encoded);
    assert.equal(decoded.frame.localPalette.length, 256);
    assert.deepEqual(decoded.frame.pixels, pixels);
  });

  it('round-trips animations that reuse the previous palette', () => {
    const baseColor: RgbColor = [0, 0, 0];
    const extraColor: RgbColor = [255, 128, 0];

    const pixels1 = new Uint8Array(PIXEL_COUNT * 3);
    const pixels2 = new Uint8Array(PIXEL_COUNT * 3);
    pixels2[0] = extraColor[0];
    pixels2[1] = extraColor[1];
    pixels2[2] = extraColor[2];

    const animationBytes = encodeAnimation([
      { timeMs: 100, reusePalette: false, localPalette: [baseColor], pixels: pixels1 },
      { timeMs: 200, reusePalette: true, localPalette: [extraColor], pixels: pixels2 },
    ]);

    const decoded = decodeAnimation(animationBytes);
    assert.equal(decoded.length, 2);
    assert.deepEqual(decoded[0]?.palette, [baseColor]);
    assert.equal(decoded[1]?.reusePalette, true);
    assert.deepEqual(decoded[1]?.localPalette, [extraColor]);
    assert.deepEqual(decoded[1]?.palette, [baseColor, extraColor]);
    assert.deepEqual(decoded[1]?.pixels, pixels2);
  });

  it('rejects a wrong start byte, wrong length, missing colours and cut-off data', () => {
    const pixels = new Uint8Array(PIXEL_COUNT * 3);
    const valid = encodeFrame(createFrameFromRgb(pixels, 10));

    const badMagic = new Uint8Array(valid);
    badMagic[0] = 0xbb;
    assert.throws(() => decodeFrame(badMagic));

    const badLength = new Uint8Array(valid);
    badLength[1] = (badLength[1] ?? 0) + 1;
    assert.throws(() => decodeFrame(badLength));

    assert.throws(() => decodeFrame(valid.subarray(0, valid.length - 1)));
    assert.throws(() => encodePixelData(pixels, [[255, 0, 0]]));
  });
});
