import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DitooClient, MockTransport, bytesToHex, encodeSleepPacket } from '../dist/index.js';

describe('sleep', () => {
  it('matches what the speaker went to sleep on', () => {
    // Sent from the playground on firmware 306006.
    assert.equal(bytesToHex(encodeSleepPacket({ minutes: 1, volume: 50, color: [255, 140, 0], brightness: 50 })), '010d0040010001000032ff8c00323e0202');
    assert.throws(() => encodeSleepPacket({ minutes: 0 }), RangeError);
    assert.throws(() => encodeSleepPacket({ minutes: 30, volume: 101 }), RangeError);
    assert.equal(encodeSleepPacket({ minutes: 30, mode: 7 })[5], 7);
    assert.throws(() => encodeSleepPacket({ minutes: 30, mode: 256 }), RangeError);
  });

  it('starts and stops through the client', async () => {
    const transport = new MockTransport();
    const client = new DitooClient(transport);
    await client.connect();
    await client.startSleep({ minutes: 30 });
    await client.stopSleep();
    assert.deepEqual(transport.sent, [encodeSleepPacket({ minutes: 30 }), encodeSleepPacket({ minutes: 30 }, false)]);
    client.dispose();
  });
});
