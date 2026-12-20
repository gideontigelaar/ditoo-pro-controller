import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ACK_BYTE,
  Command,
  DitooClient,
  MockTransport,
  StartupChannel,
  bytesToHex,
  decodePeriodicTimeReply,
  decodeResponse,
  decodeStartupChannelReply,
  encodeExtendedPacket,
  encodeGetPeriodicTimePacket,
  encodeGetStartupChannelPacket,
  encodeResponse,
  encodeSetPeriodicTimePacket,
  encodeSetPlayDurationPacket,
  encodeSetStartupChannelPacket,
} from '../dist/index.js';

const reply = (command: number, ...data: number[]) => decodeResponse(encodeResponse(command, ACK_BYTE, new Uint8Array(data)));

describe('channel settings', () => {
  // Read after picking Clock, Lighting and Atmosphere in the app, on firmware 306006.
  it('read and set the startup channel', async () => {
    assert.equal(bytesToHex(encodeGetStartupChannelPacket()), '0104008a008e0002');
    assert.equal(bytesToHex(encodeSetStartupChannelPacket(StartupChannel.Light)), '0105008a0101910002');
    assert.equal(decodeStartupChannelReply(reply(Command.StartupChannel, 0x08)), StartupChannel.Marquee);
    assert.throws(() => encodeSetStartupChannelPacket(9), RangeError);
    assert.throws(() => encodeSetStartupChannelPacket(3), RangeError);

    const transport = new MockTransport();
    const client = new DitooClient(transport, { timeoutMs: 200 });
    await client.connect();
    const channel = client.getStartupChannel();
    await new Promise((resolve) => setTimeout(resolve, 0));
    transport.emitData(encodeResponse(Command.StartupChannel, ACK_BYTE, new Uint8Array([1])));
    assert.equal(await channel, StartupChannel.Light);
    client.dispose();
  });
});

describe('channel timing', () => {
  // Sent from the playground. 10 showed the time on Custom about every 10 s, 2 sped up Cloud.
  it('sends seconds as two bytes, low first', async () => {
    assert.equal(bytesToHex(encodeSetPeriodicTimePacket(10)), '010600bd140a00e10002');
    assert.equal(bytesToHex(encodeGetPeriodicTimePacket()), '010400bd15d60002');
    assert.equal(decodePeriodicTimeReply(reply(Command.Extended, 0x15, 0x0a, 0x00)), 10);
    assert.throws(() => decodePeriodicTimeReply(reply(Command.Extended, 0x19, 0x01)), /unexpected reply/);
    assert.deepEqual(encodeSetPlayDurationPacket(2), encodeExtendedPacket(0x1b, new Uint8Array([2, 0])));
    assert.throws(() => encodeSetPlayDurationPacket(0), RangeError);

    const transport = new MockTransport();
    const client = new DitooClient(transport, { timeoutMs: 200 });
    await client.connect();
    const seconds = client.getPeriodicTime();
    await new Promise((resolve) => setTimeout(resolve, 0));
    transport.emitData(encodeResponse(Command.Extended, ACK_BYTE, new Uint8Array([0x15, 0x2c, 0x01])));
    assert.equal(await seconds, 300);
    client.dispose();
  });
});
