import { Command } from './command.js';
import { ExtendedCommand, encodeExtendedPacket } from './extended.js';
import { assertIntRange, encodePacket } from './packet.js';

// Custom 1 to 3 in the app.
export const SLOT_COUNT = 3;

const CHUNK_BYTES = 256;

const assertSlot = (slot: number) => assertIntRange(slot, 0, SLOT_COUNT - 1, 'slot');

// Opcode 8c: a start packet with the size and slot, numbered chunks of up to 256 bytes, then an end packet.
export const encodeSlotPackets = (slot: number, animation: Uint8Array): Uint8Array[] => {
  assertSlot(slot);

  if (animation.length === 0) {
    throw new RangeError('Animation data must not be empty');
  }

  const size = new Uint8Array(4);
  new DataView(size.buffer).setUint32(0, animation.length, true);

  const packets = [encodePacket(Command.UserDefine, new Uint8Array([0, ...size, slot]))];

  for (let offset = 0, index = 0; offset < animation.length; offset += CHUNK_BYTES, index += 1) {
    const part = animation.subarray(offset, offset + CHUNK_BYTES);
    const payload = new Uint8Array(7 + part.length);
    payload[0] = 1;
    payload.set(size, 1);
    new DataView(payload.buffer).setUint16(5, index, true);
    payload.set(part, 7);
    packets.push(encodePacket(Command.UserDefine, payload));
  }

  packets.push(encodePacket(Command.UserDefine, new Uint8Array([2])));
  return packets;
};

// Picks the slot the Custom screen shows.
export const encodeShowSlotPacket = (slot: number): Uint8Array => {
  assertSlot(slot);
  return encodeExtendedPacket(ExtendedCommand.ShowSlot, new Uint8Array([slot]));
};

export const encodeClearSlotPacket = (slot: number): Uint8Array => {
  assertSlot(slot);
  return encodeExtendedPacket(ExtendedCommand.ClearSlot, new Uint8Array([slot]));
};
