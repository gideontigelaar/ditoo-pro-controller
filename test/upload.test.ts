import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ACK_BYTE,
  AnimationControlWord,
  Command,
  DitooClient,
  MockTransport,
  encodeAnimationPacket,
  encodeAnimationPackets,
  encodeImage,
  encodePacket,
  encodeResponse,
  encodeStillPacket,
} from '../dist/index.js';
import type { UploadProgress } from '../dist/index.js';

describe('stills', () => {
  it('go in one 44 packet after a fixed header', async () => {
    const pixels = new Uint8Array(16 * 16 * 3).fill(200);
    const frame = encodeImage(pixels);
    assert.deepEqual(encodeStillPacket(frame), encodePacket(Command.SetBoxColor, new Uint8Array([0x00, 0x0a, 0x0a, 0x04, ...frame])));
    assert.throws(() => encodeStillPacket(new Uint8Array(0)), RangeError);

    const transport = new MockTransport();
    const client = new DitooClient(transport);
    await client.connect();
    await client.sendStill(pixels);
    assert.deepEqual(transport.sent, [encodeStillPacket(frame)]);
    client.dispose();
  });
});

describe('animation uploads', () => {
  it('keep other commands out of the upload and report progress', async () => {
    const transport = new MockTransport();
    const client = new DitooClient(transport, { timeoutMs: 500, interPacketDelayMs: 1 });
    await client.connect();

    const animation = new Uint8Array(600).fill(0x11);
    const progress: UploadProgress[] = [];
    const upload = client.sendAnimation(animation, { onProgress: (p) => progress.push(p) });
    const volume = client.getVolume();

    await upload;
    assert.deepEqual(transport.sent, encodeAnimationPackets(animation).concat(transport.sent.slice(4)));
    assert.equal(transport.sent[4]?.[3], Command.GetVolume);
    transport.emitData(encodeResponse(Command.GetVolume, ACK_BYTE, new Uint8Array([5])));
    assert.equal(await volume, 5);

    assert.deepEqual(
      progress.map((p) => [p.sentPackets, p.sentBytes]),
      [
        [1, 0],
        [2, 256],
        [3, 512],
        [4, 600],
      ],
    );
    assert.ok(progress.every((p) => p.totalBytes === 600 && p.totalPackets === 4));

    client.dispose();
  });

  it('stop when aborted and tell the speaker with TerminateSending', async () => {
    const transport = new MockTransport();
    const client = new DitooClient(transport, { interPacketDelayMs: 0 });
    await client.connect();

    const controller = new AbortController();
    const upload = client.sendAnimation(new Uint8Array(1000), {
      signal: controller.signal,
      onProgress: (p) => {
        if (p.sentPackets === 2) {
          controller.abort();
        }
      },
    });

    await assert.rejects(
      () => upload,
      (err: Error) => err.name === 'AbortError',
    );
    assert.equal(transport.sent.length, 3);
    assert.deepEqual(transport.sent[2], encodeAnimationPacket({ controlWord: AnimationControlWord.TerminateSending }));

    const aborted = new AbortController();
    aborted.abort();
    await assert.rejects(() => client.sendAnimation(new Uint8Array(10), { signal: aborted.signal }));
    await assert.rejects(() => client.sendAnimation(new Uint8Array(0)), RangeError);
    assert.equal(transport.sent.length, 3);

    client.dispose();
  });
});
