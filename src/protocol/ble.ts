import { checksum16 } from './packet.js';

// BLE envelope: fe ef aa 55, length (LE16), sequence (BE16), 3 zero bytes, opcode, payload, checksum (LE16).

export const BLE_HEADER = new Uint8Array([0xfe, 0xef, 0xaa, 0x55]);
export const BLE_SEQUENCE_MIN = 0x0101;
export const BLE_SEQUENCE_MAX = 0x01ff;

const MAX_BLE_PAYLOAD_LENGTH = 0xffff - 7;

export const nextBleSequence = (current: number): number => {
  if (!Number.isInteger(current) || current < BLE_SEQUENCE_MIN || current > BLE_SEQUENCE_MAX) {
    throw new RangeError(`BLE sequence must be between 0x${BLE_SEQUENCE_MIN.toString(16)} and 0x${BLE_SEQUENCE_MAX.toString(16)}, got ${current}`);
  }

  return current === BLE_SEQUENCE_MAX ? BLE_SEQUENCE_MIN : current + 1;
};

export const encodeBleEnvelope = (payload: Uint8Array, sequence: number = BLE_SEQUENCE_MIN): Uint8Array => {
  if (!Number.isInteger(sequence) || sequence < 0 || sequence > 0xffff) {
    throw new RangeError(`sequence must be a uint16, got ${sequence}`);
  }

  if (payload.length > MAX_BLE_PAYLOAD_LENGTH) {
    throw new RangeError(`BLE payload length ${payload.length} exceeds maximum ${MAX_BLE_PAYLOAD_LENGTH}`);
  }

  const wire = new Uint8Array(payload.length + 13);
  const view = new DataView(wire.buffer, wire.byteOffset, wire.byteLength);

  wire.set(BLE_HEADER, 0);
  view.setUint16(4, payload.length + 7, true);
  view.setUint16(6, sequence, false);
  wire.set(payload, 11);
  view.setUint16(wire.length - 2, checksum16(wire.subarray(4, wire.length - 2)), true);

  return wire;
};
