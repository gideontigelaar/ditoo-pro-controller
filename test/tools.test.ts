import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  Command,
  DitooClient,
  MockTransport,
  Stopwatch,
  bytesToHex,
  encodeCountdownPacket,
  encodeNoiseMeterPacket,
  encodePacket,
  encodeScoreboardPacket,
  encodeStopwatchPacket,
} from '../dist/index.js';

const tool = (...payload: number[]) => encodePacket(Command.Tool, new Uint8Array(payload));

describe('tools', () => {
  it('put the tool number first', () => {
    assert.equal(bytesToHex(encodeStopwatchPacket(Stopwatch.Start)), '010500720001780002');
    assert.deepEqual(encodeStopwatchPacket(Stopwatch.Reset), tool(0, 2));
    assert.deepEqual(encodeScoreboardPacket(12, 345), tool(1, 1, 12, 0, 0x59, 0x01));
    assert.deepEqual(encodeScoreboardPacket(0, 0, false), tool(1, 0, 0, 0, 0, 0));
    assert.deepEqual(encodeNoiseMeterPacket(true), tool(2, 1));
    assert.deepEqual(encodeNoiseMeterPacket(false), tool(2, 2));
    assert.deepEqual(encodeCountdownPacket(5, 30), tool(3, 1, 5, 30));
  });

  it('check the ranges', () => {
    assert.throws(() => encodeStopwatchPacket(3), RangeError);
    assert.throws(() => encodeScoreboardPacket(1000, 0), RangeError);
    assert.throws(() => encodeCountdownPacket(60, 0), RangeError);
  });

  it('go through the client', async () => {
    const transport = new MockTransport();
    const client = new DitooClient(transport);
    await client.connect();
    await client.setScoreboard(3, 2);
    await client.setCountdown(1, 0, false);
    assert.deepEqual(transport.sent, [tool(1, 1, 3, 0, 2, 0), tool(3, 0, 1, 0)]);
    client.dispose();
  });
});
