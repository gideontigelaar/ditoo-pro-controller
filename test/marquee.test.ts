import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Command, DitooClient, MockTransport, encodeMarqueePackets, encodePacket } from '../dist/index.js';

// The opcode and payload of a packet.
const parts = (packet: Uint8Array) => [packet[3], [...packet.subarray(4, packet.length - 3)]] as const;

describe('marquee', () => {
  it('sends the speed, a palette frame, the glyphs and then the text', () => {
    const packets = encodeMarqueePackets('Hello Ditoo', { color: [255, 0, 0], speed: 1 });
    assert.equal(packets.length, 8);
    assert.deepEqual(packets[0], encodePacket(Command.Marquee, new Uint8Array([1])));
    assert.deepEqual(packets[1], encodePacket(Command.MarqueeText, new Uint8Array([0, 1])));

    const [opcode, palette] = parts(packets[2] as Uint8Array);
    assert.equal(opcode, Command.MarqueeFrame);
    assert.deepEqual(palette.slice(4, 11), [0xaa, 0x07, 0x04, 0x43, 0, 0, 0]);
    assert.deepEqual(palette.slice(11 + 126 * 3, 11 + 128 * 3), [0, 0, 0, 255, 0, 0]);

    // Five characters a packet, with 32 bytes of glyph after each.
    assert.deepEqual(parts(packets[3] as Uint8Array)[1].slice(0, 5), [11, 0, 5, 0x48, 0]);
    assert.deepEqual(parts(packets[5] as Uint8Array)[1].slice(0, 5), [11, 10, 1, 0x6f, 0]);
    assert.deepEqual(parts(packets[6] as Uint8Array)[1].slice(0, 4), [1, 11, 0x48, 0]);
    assert.equal(parts(packets[7] as Uint8Array)[0], Command.MarqueeFrame);
  });

  it('checks the text and speed', () => {
    assert.throws(() => encodeMarqueePackets(''), RangeError);
    assert.throws(() => encodeMarqueePackets('x'.repeat(256)), RangeError);
    assert.throws(() => encodeMarqueePackets('Hi', { speed: 31 }), RangeError);
    assert.equal(parts(encodeMarqueePackets('😀')[3] as Uint8Array)[1][3], 0x20);
  });

  it('goes through the client', async () => {
    const transport = new MockTransport();
    const client = new DitooClient(transport);
    await client.connect();
    await client.showMarquee('Hi');
    assert.deepEqual(transport.sent, encodeMarqueePackets('Hi'));
    client.dispose();
  });
});
