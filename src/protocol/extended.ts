import { Command } from './command.js';
import { assertUint8, encodePacket } from './packet.js';

/** Newer settings share opcode bd, with the setting in the next byte. */
export const ExtendedCommand = {
  SetPeriodicTime: 0x14,
  GetPeriodicTime: 0x15,
  ClearSlot: 0x16,
  ShowSlot: 0x17,
  RememberVolume: 0x19,
  PlayDuration: 0x1b,
} as const;

export const encodeExtendedPacket = (selector: number, params: Uint8Array = new Uint8Array(0)): Uint8Array => {
  assertUint8(selector, 'selector');
  const payload = new Uint8Array(1 + params.length);
  payload[0] = selector;
  payload.set(params, 1);
  return encodePacket(Command.Extended, payload);
};

/** "Remember power on volume" in the app. */
export const encodeGetRememberVolumePacket = (): Uint8Array => encodeExtendedPacket(ExtendedCommand.RememberVolume, new Uint8Array([0xff]));

export const encodeSetRememberVolumePacket = (enabled: boolean): Uint8Array =>
  encodeExtendedPacket(ExtendedCommand.RememberVolume, new Uint8Array([enabled ? 1 : 0]));
