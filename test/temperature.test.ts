import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ACK_BYTE,
  Command,
  DitooClient,
  MockTransport,
  bytesToHex,
  encodeGetTemperatureUnitPacket,
  encodePacket,
  encodeResponse,
  encodeSetTemperatureUnitPacket,
} from '../dist/index.js';

describe('temperature unit', () => {
  it('reads and sets the temperature unit like the 24-hour clock', async () => {
    assert.equal(bytesToHex(encodeGetTemperatureUnitPacket()), '0104002bff2e0102');
    assert.deepEqual(encodeSetTemperatureUnitPacket('fahrenheit'), encodePacket(Command.TemperatureUnit, new Uint8Array([1])));

    const transport = new MockTransport();
    const client = new DitooClient(transport, { timeoutMs: 200 });
    await client.connect();
    const unit = client.getTemperatureUnit();
    transport.emitData(encodeResponse(Command.TemperatureUnit, ACK_BYTE, new Uint8Array([0])));
    assert.equal(await unit, 'celsius');

    client.dispose();
  });
});
