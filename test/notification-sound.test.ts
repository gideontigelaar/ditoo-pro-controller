import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ACK_BYTE,
  Command,
  DitooClient,
  MockTransport,
  bytesToHex,
  decodeNotificationSoundReply,
  decodeResponse,
  encodeGetNotificationSoundPacket,
  encodeResponse,
  encodeSetNotificationSoundPacket,
} from '../dist/index.js';

describe('notification sound', () => {
  // Sent from the playground on firmware 306006. 10 was quieter at startup, 0 silent.
  it('reads with 00 and sets with 01', () => {
    assert.equal(bytesToHex(encodeGetNotificationSoundPacket()), '010400bb00bf0002');
    assert.equal(bytesToHex(encodeSetNotificationSoundPacket(10)), '010500bb010acb0002');
    assert.throws(() => encodeSetNotificationSoundPacket(101), RangeError);
    assert.equal(decodeNotificationSoundReply(decodeResponse(encodeResponse(Command.NotificationSound, ACK_BYTE, new Uint8Array([0x31])))), 49);
    assert.throws(() => decodeNotificationSoundReply(decodeResponse(encodeResponse(Command.NotificationSound, ACK_BYTE, new Uint8Array(0)))), /length/);
  });

  it('goes through the client', async () => {
    const transport = new MockTransport();
    const client = new DitooClient(transport, { timeoutMs: 200 });
    await client.connect();
    await client.setNotificationSound(0);
    const volume = client.getNotificationSound();
    await new Promise((resolve) => setTimeout(resolve, 0));
    transport.emitData(encodeResponse(Command.NotificationSound, ACK_BYTE, new Uint8Array([0])));
    assert.equal(await volume, 0);
    assert.deepEqual(transport.sent, [encodeSetNotificationSoundPacket(0), encodeGetNotificationSoundPacket()]);
    client.dispose();
  });
});
