import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ACK_BYTE,
  Command,
  DisplayMode,
  DitooClient,
  LightEffect,
  MAX_CLOCK_STYLE,
  MAX_LIGHT_EFFECT,
  MAX_VISUALIZER,
  MockTransport,
  bytesToHex,
  encodeGetHour24Packet,
  encodeGetStatePacket,
  encodePacket,
  encodeResponse,
  encodeScreenOffPacket,
  encodeSetBoxModePacket,
  encodeShowClockPacket,
  encodeShowCloudPacket,
  encodeShowCustomPacket,
  encodeShowLightPacket,
  encodeShowLyricsPacket,
  encodeShowVisualizerPacket,
  hexToBytes,
} from '../dist/index.js';

// The opcode 45 payload of a packet.
const payload = (packet: Uint8Array) => bytesToHex(packet.subarray(4, packet.length - 3));

describe('display modes', () => {
  it('send the bytes the speaker switched on', () => {
    assert.equal(payload(encodeShowClockPacket(true)), '00010001000000ffffff');
    assert.equal(payload(encodeShowClockPacket(false, 7, [0xff, 0x8c, 0x00])), '00000701000000ff8c00');
    assert.equal(payload(encodeShowClockPacket(true, 0, [255, 255, 255], { weather: true, temperature: true, date: true })), '00010001010101ffffff');
    assert.equal(payload(encodeShowClockPacket(true, 0, [255, 255, 255], { date: true })), '00010001000001ffffff');
    assert.throws(() => encodeShowClockPacket(true, MAX_CLOCK_STYLE + 1), RangeError);
    assert.equal(payload(encodeShowLightPacket([0xff, 0x8c, 0x00], 100)), '01ff8c00640001000000');
    assert.equal(payload(encodeScreenOffPacket(50)), '01000000320000000000');
    assert.equal(payload(encodeShowCloudPacket()), '02');
    assert.equal(payload(encodeShowVisualizerPacket()), '04000000000000000000');
    assert.throws(() => encodeShowVisualizerPacket(MAX_VISUALIZER + 1), RangeError);
    assert.equal(payload(encodeShowCustomPacket()), '05');
    assert.equal(encodeShowCustomPacket()[3], Command.SetBoxMode);
    assert.equal(payload(encodeShowLightPacket([0xff, 0x8c, 0x00], 50, LightEffect.Plants)), '01ff8c00320201000000');
    assert.throws(() => encodeShowLightPacket([0, 0, 0], 50, MAX_LIGHT_EFFECT + 1), RangeError);
    assert.throws(() => encodeShowLightPacket([0, 0, 0], 101), RangeError);
    assert.throws(() => encodeShowLightPacket([256, 0, 0], 50), RangeError);
    assert.equal(payload(encodeShowLyricsPacket()), '06000000');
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

    await client.showLight([0, 0, 255], 30);
    assert.deepEqual(transport.sent.at(-1), encodeShowLightPacket([0, 0, 255], 30));

    const off = client.screenOff();
    await new Promise((resolve) => setTimeout(resolve, 0));
    transport.emitData(encodeResponse(Command.GetState, ACK_BYTE, hexToBytes('010000ff5000000001034200ff50000601000000286e')));
    await off;
    assert.deepEqual(transport.sent.at(-1), encodeScreenOffPacket(0x42));

    // Seen after Light on firmware 306006.
    const bright = client.screenOff();
    await new Promise((resolve) => setTimeout(resolve, 0));
    transport.emitData(encodeResponse(Command.GetState, ACK_BYTE, hexToBytes('0100000299c5ff000101ff01ffffff0d01000000286e')));
    await bright;
    assert.deepEqual(transport.sent.at(-1), encodeScreenOffPacket(100));
    client.dispose();
  });

  it('send raw screen bytes', async () => {
    const transport = new MockTransport();
    const client = new DitooClient(transport);
    await client.connect();
    await client.setBoxMode(new Uint8Array([6, 0, 0, 0]));
    assert.deepEqual(transport.sent, [encodeShowLyricsPacket()]);
    assert.deepEqual(encodeSetBoxModePacket(new Uint8Array([1])), encodePacket(Command.SetBoxMode, new Uint8Array([1])));
    client.dispose();
  });
});
