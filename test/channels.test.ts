import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ACK_BYTE,
  Command,
  DitooClient,
  MockTransport,
  StartupChannel,
  bytesToHex,
  decodeResponse,
  decodeStartupChannelReply,
  encodeGetStartupChannelPacket,
  encodeResponse,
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
