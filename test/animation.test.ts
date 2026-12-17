import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AnimationControlWord,
  Command,
  MAX_ANIMATION_CHUNK_BYTES,
  encodeAnimationPacket,
  encodeAnimationPackets,
  encodeAnimationPayload,
  encodePacket,
} from '../dist/index.js';

describe('animation upload packets', () => {
  it('encodes start, data and terminate payloads', () => {
    assert.deepEqual(
      encodeAnimationPayload({ controlWord: AnimationControlWord.StartSending, fileSize: 0x01020304 }),
      new Uint8Array([0, 0x04, 0x03, 0x02, 0x01]),
    );
    assert.deepEqual(
      encodeAnimationPayload({
        controlWord: AnimationControlWord.SendingData,
        fileSize: 300,
        offsetId: 1,
        imagePart: new Uint8Array([0xaa, 0xbb]),
      }),
      new Uint8Array([1, 0x2c, 0x01, 0, 0, 0x01, 0x00, 0xaa, 0xbb]),
    );
    assert.deepEqual(encodeAnimationPacket({ controlWord: AnimationControlWord.TerminateSending }), encodePacket(Command.Animation, new Uint8Array([2])));
    assert.throws(() => encodeAnimationPayload({ controlWord: AnimationControlWord.StartSending }), RangeError);
    assert.throws(
      () =>
        encodeAnimationPayload({
          controlWord: AnimationControlWord.SendingData,
          fileSize: 300,
          offsetId: 0,
          imagePart: new Uint8Array(MAX_ANIMATION_CHUNK_BYTES + 1),
        }),
      RangeError,
    );
  });

  it('splits an animation into a start packet and 256-byte chunks', () => {
    const animation = new Uint8Array(600).map((_, i) => i & 0xff);
    const packets = encodeAnimationPackets(animation);
    assert.equal(packets.length, 4);
    assert.deepEqual(packets[0], encodeAnimationPacket({ controlWord: AnimationControlWord.StartSending, fileSize: 600 }));
    assert.deepEqual(
      packets[3],
      encodeAnimationPacket({
        controlWord: AnimationControlWord.SendingData,
        fileSize: 600,
        offsetId: 2,
        imagePart: animation.subarray(512),
      }),
    );
    assert.throws(() => encodeAnimationPackets(new Uint8Array(0)), RangeError);
  });
});
