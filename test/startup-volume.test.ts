import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ACK_BYTE,
  Command,
  DitooClient,
  MockTransport,
  bytesToHex,
  decodeResponse,
  decodeStartupVolumeReply,
  encodeGetStartupVolumePacket,
  encodeResponse,
  encodeSetStartupVolumePacket,
} from '../dist/index.js';

describe('startup sound', () => {
  // Sent from the playground on firmware 306006. 10 was quieter after a restart, 0 silent.
  it('reads with 00 and sets with 01', () => {
    assert.equal(bytesToHex(encodeGetStartupVolumePacket()), '010400bb00bf0002');
    assert.equal(bytesToHex(encodeSetStartupVolumePacket(10)), '010500bb010acb0002');
    assert.throws(() => encodeSetStartupVolumePacket(101), RangeError);
    assert.equal(decodeStartupVolumeReply(decodeResponse(encodeResponse(Command.StartupVolume, ACK_BYTE, new Uint8Array([0x31])))), 49);
    assert.throws(() => decodeStartupVolumeReply(decodeResponse(encodeResponse(Command.StartupVolume, ACK_BYTE, new Uint8Array(0)))), /length/);
  });

  it('goes through the client', async () => {
    const transport = new MockTransport();
    const client = new DitooClient(transport, { timeoutMs: 200 });
    await client.connect();
    await client.setStartupVolume(0);
    const volume = client.getStartupVolume();
    await new Promise((resolve) => setTimeout(resolve, 0));
    transport.emitData(encodeResponse(Command.StartupVolume, ACK_BYTE, new Uint8Array([0])));
    assert.equal(await volume, 0);
    assert.deepEqual(transport.sent, [encodeSetStartupVolumePacket(0), encodeGetStartupVolumePacket()]);
    client.dispose();
  });
});
