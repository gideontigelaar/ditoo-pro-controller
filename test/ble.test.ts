import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BLE_HEADER, BLE_SEQUENCE_MAX, BLE_SEQUENCE_MIN, bytesToHex, encodeBleEnvelope, nextBleSequence } from '../dist/index.js';

describe('BLE envelope', () => {
  it('wraps opcode and payload with a big-endian sequence', () => {
    // Brightness 0 as the first command of a session.
    const wire = encodeBleEnvelope(new Uint8Array([0x74, 0x00]), BLE_SEQUENCE_MIN);
    assert.equal(bytesToHex(wire), 'feefaa550900010100000074007f00');
    assert.deepEqual(wire.subarray(0, 4), BLE_HEADER);

    const later = encodeBleEnvelope(new Uint8Array([0x09]), 0x0123);
    assert.equal(bytesToHex(later.subarray(6, 8)), '0123');
    assert.equal(later.length, 14);
  });

  it('wraps the sequence from 0x01ff back to 0x0101', () => {
    assert.equal(nextBleSequence(BLE_SEQUENCE_MIN), 0x0102);
    assert.equal(nextBleSequence(BLE_SEQUENCE_MAX), BLE_SEQUENCE_MIN);
    assert.throws(() => nextBleSequence(0x0100), RangeError);
    assert.throws(() => nextBleSequence(0x0200), RangeError);
  });

  it('rejects sequences outside 16 bits', () => {
    assert.throws(() => encodeBleEnvelope(new Uint8Array([0x09]), 0x10000), RangeError);
  });
});
