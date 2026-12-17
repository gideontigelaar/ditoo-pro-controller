import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_ANIMATION_FRAME_MS,
  DEFAULT_IMAGE_FRAME_MS,
  DitooClient,
  MockTransport,
  PIXEL_COUNT,
  decodeAnimation,
  encodeAnimationPackets,
  encodeImage,
  encodeImageAnimation,
  rgbaToRgb,
} from '../dist/index.js';

describe('images', () => {
  it('blend see-through canvas pixels onto the background', () => {
    const rgba = new Uint8ClampedArray(PIXEL_COUNT * 4);
    rgba.set([200, 100, 50, 255], 0);
    rgba.set([200, 100, 50, 0], 4);
    rgba.set([255, 255, 255, 128], 8);

    const rgb = rgbaToRgb(rgba, [10, 20, 30]);
    assert.deepEqual([...rgb.subarray(0, 9)], [200, 100, 50, 10, 20, 30, 133, 138, 143]);
    assert.throws(() => rgbaToRgb(new Uint8Array(10)), RangeError);
    assert.throws(() => rgbaToRgb(rgba, [256, 0, 0]), RangeError);
  });

  it('encode a still image as one frame', () => {
    const rgba = new Uint8ClampedArray(PIXEL_COUNT * 4).fill(255);
    const [frame] = decodeAnimation(encodeImage(rgba));
    assert.equal(frame?.timeMs, DEFAULT_IMAGE_FRAME_MS);
    assert.deepEqual(frame?.pixels, new Uint8Array(PIXEL_COUNT * 3).fill(255));

    const rgb = new Uint8Array(PIXEL_COUNT * 3).fill(7);
    assert.equal(decodeAnimation(encodeImage(rgb, { timeMs: 250 }))[0]?.timeMs, 250);
    assert.throws(() => encodeImage(new Uint8Array(100)), RangeError);
  });

  it('encode frames with a shared or their own duration', () => {
    const black = new Uint8Array(PIXEL_COUNT * 3);
    const white = new Uint8ClampedArray(PIXEL_COUNT * 4).fill(255);
    const frames = decodeAnimation(encodeImageAnimation([black, { pixels: white, timeMs: 500 }]));
    assert.deepEqual(
      frames.map((frame) => frame.timeMs),
      [DEFAULT_ANIMATION_FRAME_MS, 500],
    );
    assert.deepEqual(frames[1]?.pixels, new Uint8Array(PIXEL_COUNT * 3).fill(255));
    assert.equal(decodeAnimation(encodeImageAnimation([black, black], { timeMs: 40 }))[1]?.timeMs, 40);
    assert.throws(() => encodeImageAnimation([]), RangeError);
  });

  it('go through the client as animation uploads', async () => {
    const transport = new MockTransport();
    const client = new DitooClient(transport, { interPacketDelayMs: 0 });
    await client.connect();

    const rgba = new Uint8ClampedArray(PIXEL_COUNT * 4).fill(128);
    await client.sendImage(rgba);
    const imagePackets = encodeAnimationPackets(encodeImage(rgba));
    assert.deepEqual(transport.sent, imagePackets);

    const rgb = new Uint8Array(PIXEL_COUNT * 3);
    await client.sendFrames([rgb, { pixels: rgba, timeMs: 300 }], { timeMs: 200 });
    assert.deepEqual(
      transport.sent.slice(imagePackets.length),
      encodeAnimationPackets(encodeImageAnimation([rgb, { pixels: rgba, timeMs: 300 }], { timeMs: 200 })),
    );

    client.dispose();
  });
});
