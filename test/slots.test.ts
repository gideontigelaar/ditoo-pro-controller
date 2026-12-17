import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ACK_BYTE,
  Command,
  DitooClient,
  MockTransport,
  bytesToHex,
  encodePacket,
  encodeResponse,
  encodeShowCustomPacket,
  encodeClearSlotPacket,
  encodeShowSlotPacket,
  encodeSlotPackets,
} from '../dist/index.js';

const animation = new Uint8Array(300).map((_, i) => i & 0xff);

describe('custom slots', () => {
  it('upload like 8b, with the slot in the start packet and an end packet', () => {
    const packets = encodeSlotPackets(1, animation);
    assert.equal(packets.length, 4);
    assert.deepEqual(packets[0], encodePacket(Command.UserDefine, new Uint8Array([0, 0x2c, 0x01, 0, 0, 1])));
    assert.deepEqual(packets[2], encodePacket(Command.UserDefine, new Uint8Array([1, 0x2c, 0x01, 0, 0, 1, 0, ...animation.subarray(256)])));
    assert.equal(bytesToHex(packets[3]!), '0104008c02920002');
    assert.throws(() => encodeSlotPackets(3, animation), RangeError);
    assert.throws(() => encodeSlotPackets(0, new Uint8Array(0)), RangeError);
  });

  it('select and clear a slot with bd 17 and bd 16', () => {
    assert.equal(bytesToHex(encodeShowSlotPacket(2)), '010500bd1702db0002');
    assert.equal(bytesToHex(encodeClearSlotPacket(0)), '010500bd1600d80002');
    assert.throws(() => encodeShowSlotPacket(-1), RangeError);
  });

  it('wait for the speaker to be ready, then send the rest', async () => {
    const transport = new MockTransport();
    const client = new DitooClient(transport, { interPacketDelayMs: 0 });
    await client.connect();

    const save = client.saveSlot(0, animation);
    const volume = client.getVolume();
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(transport.sent.length, 1);
    transport.emitData(encodeResponse(Command.UserGif, ACK_BYTE, new Uint8Array(0)));
    await save;
    assert.deepEqual(transport.sent.slice(0, 4), encodeSlotPackets(0, animation));
    assert.equal(transport.sent[4]?.[3], Command.GetVolume);
    transport.emitData(encodeResponse(Command.GetVolume, ACK_BYTE, new Uint8Array([3])));
    assert.equal(await volume, 3);
    client.dispose();
  });

  it('go on without the answer', async () => {
    const transport = new MockTransport();
    const client = new DitooClient(transport, { interPacketDelayMs: 0 });
    await client.connect();
    await client.saveSlot(2, animation, { readyTimeoutMs: 20 });
    assert.deepEqual(transport.sent, encodeSlotPackets(2, animation));

    transport.sent.length = 0;
    await client.showSlot(1);
    assert.deepEqual(transport.sent, [encodeShowCustomPacket(), encodeShowSlotPacket(1)]);
    client.dispose();
  });
});
