import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ACK_BYTE,
  Command,
  DisplayMode,
  DitooClient,
  MAX_CLOCK_STYLE,
  MockTransport,
  bytesToHex,
  encodeGetHour24Packet,
  encodeGetStatePacket,
  encodeResponse,
  encodeScreenOffPacket,
  encodeShowClockPacket,
  encodeShowCloudPacket,
  encodeShowCustomPacket,
  encodeShowLightPacket,
  encodeShowVisualizerPacket,
  hexToBytes,
} from '../dist/index.js';

// The opcode 45 payload of a packet.
const payload = (packet: Uint8Array) => bytesToHex(packet.subarray(4, packet.length - 3));

describe('display modes', () => {
  it('send the bytes the speaker switched on', () => {
    assert.equal(payload(encodeShowClockPacket(true)), '00010001000000ffffff');
    assert.equal(payload(encodeShowClockPacket(false, 7, [0xff, 0x8c, 0x00])), '00000701000000ff8c00');
    assert.throws(() => encodeShowClockPacket(true, MAX_CLOCK_STYLE + 1), RangeError);
    assert.equal(payload(encodeShowLightPacket([0xff, 0x8c, 0x00], 100)), '0102ff8c006401000000');
    assert.equal(payload(encodeScreenOffPacket(50)), '01020000003200000000');
    assert.equal(payload(encodeShowCloudPacket()), '02');
    assert.equal(payload(encodeShowVisualizerPacket()), '04000000000000000000');
    assert.equal(payload(encodeShowCustomPacket()), '05');
    assert.equal(encodeShowCustomPacket()[3], Command.SetBoxMode);
    assert.throws(() => encodeShowLightPacket([0, 0, 0], 101), RangeError);
    assert.throws(() => encodeShowLightPacket([256, 0, 0], 50), RangeError);
    assert.deepEqual(Object.values(DisplayMode), [0, 1, 2, 4, 5]);
  });

  it('keep the clock format and brightness the speaker already has', async () => {
    const transport = new MockTransport();
    const client = new DitooClient(transport, { timeoutMs: 200 });
    await client.connect();

    const clock = client.showClock();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.deepEqual(transport.sent.at(-1), encodeGetHour24Packet());
    transport.emitData(encodeResponse(Command.Hour24, ACK_BYTE, new Uint8Array([0])));
    await clock;
    assert.deepEqual(transport.sent.at(-1), encodeShowClockPacket(false));
    await assert.rejects(() => client.showClock(19), RangeError);

    const light = client.showLight([255, 0, 0]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.deepEqual(transport.sent.at(-1), encodeGetStatePacket());
    transport.emitData(encodeResponse(Command.GetState, ACK_BYTE, hexToBytes('010000ff5000000001034200ff50000601000000286e')));
    await light;
    assert.deepEqual(transport.sent.at(-1), encodeShowLightPacket([255, 0, 0], 0x42));

    const given = client.showLight([0, 0, 255], 30);
    await new Promise((resolve) => setTimeout(resolve, 0));
    transport.emitData(encodeResponse(Command.GetState, ACK_BYTE, hexToBytes('010000ff5000000001034200ff50000601000000286e')));
    await given;
    assert.deepEqual(transport.sent.at(-1), encodeShowLightPacket([0, 0, 255], 30));

    // From the clock it goes out twice.
    const count = transport.sent.length;
    const fromClock = client.showLight([0, 255, 0], 30);
    await new Promise((resolve) => setTimeout(resolve, 0));
    transport.emitData(encodeResponse(Command.GetState, ACK_BYTE, hexToBytes('000100ff5000000001034200ff50000601000000286e')));
    await fromClock;
    assert.deepEqual(transport.sent.slice(count + 1), [encodeShowLightPacket([0, 255, 0], 30), encodeShowLightPacket([0, 255, 0], 30)]);

    const off = client.screenOff();
    await new Promise((resolve) => setTimeout(resolve, 0));
    transport.emitData(encodeResponse(Command.GetState, ACK_BYTE, hexToBytes('010000ff5000000001034200ff50000601000000286e')));
    await off;
    assert.deepEqual(transport.sent.at(-1), encodeScreenOffPacket(0x42));

    // Seen after Light on firmware 306006.
    const bright = client.screenOff();
    await new Promise((resolve) => setTimeout(resolve, 0));
    transport.emitData(encodeResponse(Command.GetState, ACK_BYTE, hexToBytes('010000ff500000000103a300ff50000601000000286e')));
    await bright;
    assert.deepEqual(transport.sent.at(-1), encodeScreenOffPacket(100));
    client.dispose();
  });
});
