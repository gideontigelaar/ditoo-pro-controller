import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_IMAGE_FRAME_MS,
  DEFAULT_MAX_TEXT_FRAMES,
  DEFAULT_TEXT_FRAME_MS,
  DitooClient,
  MockTransport,
  encodeAnimationPackets,
  encodeImageAnimation,
  glyphColumns,
  measureText,
  renderText,
} from '../dist/index.js';

const lit = (pixels: Uint8Array, x: number, y: number) => pixels[(y * 16 + x) * 3] !== 0;

describe('pixel text', () => {
  it('spaces glyphs by their shape', () => {
    assert.deepEqual(glyphColumns('!'), [0x5f]);
    assert.equal(glyphColumns(' ').length, 3);
    assert.deepEqual(glyphColumns('\u0007'), glyphColumns('?'));
    assert.equal(measureText('Hi!'), 5 + 1 + 3 + 1 + 1);
    assert.equal(measureText('21'), 5 + 1 + 3);
  });

  it('centres short text on one frame', () => {
    const [frame, ...rest] = renderText('Hi!', { color: [255, 0, 0] });
    assert.equal(rest.length, 0);
    assert.equal(frame?.timeMs, DEFAULT_IMAGE_FRAME_MS);
    const pixels = frame?.pixels as Uint8Array;
    // "Hi!" is 11 columns wide, so it starts at x=2, with the 7-pixel line from y=4.
    assert.equal(lit(pixels, 2, 4), true);
    assert.equal(lit(pixels, 1, 4), false);
    assert.equal(lit(pixels, 2, 3), false);
    assert.deepEqual([...pixels.subarray((4 * 16 + 2) * 3, (4 * 16 + 2) * 3 + 3)], [255, 0, 0]);
  });

  it('scrolls long text within the frame limit at the same speed', () => {
    const text = 'Hello World';
    const width = measureText(text);
    const frames = renderText(text);
    assert.equal(frames.length, Math.ceil((16 + width) / 2));
    assert.ok(frames.length <= DEFAULT_MAX_TEXT_FRAMES);
    assert.equal(frames[0]?.timeMs, DEFAULT_TEXT_FRAME_MS * 2);

    const slow = renderText(text, { maxFrames: 200, timeMs: 30 });
    assert.equal(slow.length, 16 + width);
    assert.equal(slow[0]?.timeMs, 30);
    // The first frame starts just off the right edge.
    assert.ok(!(slow[0]?.pixels as Uint8Array).some((value) => value !== 0));
    assert.throws(() => renderText(text, { maxFrames: 0 }), RangeError);
  });

  it('goes through the client as frames', async () => {
    const transport = new MockTransport();
    const client = new DitooClient(transport, { interPacketDelayMs: 0 });
    await client.connect();
    await client.sendText('OK', { color: [0, 255, 0] });
    assert.deepEqual(transport.sent, encodeAnimationPackets(encodeImageAnimation(renderText('OK', { color: [0, 255, 0] }))));
    client.dispose();
  });
});
