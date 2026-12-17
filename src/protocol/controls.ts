import { Command } from './command.js';
import { assertIntRange, encodePacket } from './packet.js';

export const MAX_BRIGHTNESS = 100;
// The speaker clamps higher values to 15.
export const MAX_VOLUME = 15;

// Settings that take 00 or 01 are read with ff.
const QUERY = 0xff;

export const encodeSetBrightnessPacket = (brightness: number): Uint8Array => {
  assertIntRange(brightness, 0, MAX_BRIGHTNESS, 'brightness');
  return encodePacket(Command.SetBrightness, new Uint8Array([brightness]));
};

export const encodeSetVolumePacket = (volume: number): Uint8Array => {
  assertIntRange(volume, 0, MAX_VOLUME, 'volume');
  return encodePacket(Command.SetVolume, new Uint8Array([volume]));
};

export const encodeGetVolumePacket = (): Uint8Array => encodePacket(Command.GetVolume);

export const encodeGetHour24Packet = (): Uint8Array => encodePacket(Command.Hour24, new Uint8Array([QUERY]));

export const encodeSetHour24Packet = (enabled: boolean): Uint8Array => encodePacket(Command.Hour24, new Uint8Array([enabled ? 1 : 0]));

export const encodeGetFirmwarePacket = (): Uint8Array => encodePacket(Command.GetFirmware, new Uint8Array([0x00]));

// Includes the display mode and brightness.
export const encodeGetStatePacket = (): Uint8Array => encodePacket(Command.GetState);

// Raw bytes, as the layouts differ between models and aren't confirmed for the Ditoo Pro.
export const encodeSetBoxModePacket = (payload: Uint8Array): Uint8Array => encodePacket(Command.SetBoxMode, payload);
