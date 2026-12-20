import { Command } from './command.js';
import { assertIntRange, encodePacket } from './packet.js';

export const MAX_BRIGHTNESS = 100;
/** The speaker clamps higher values to 15. */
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

/** "Notification sound" in the app: turning on and Bluetooth connecting or disconnecting. 0 is off. */
export const encodeSetNotificationSoundPacket = (volume: number): Uint8Array => {
  assertIntRange(volume, 0, 100, 'volume');
  return encodePacket(Command.NotificationSound, new Uint8Array([1, volume]));
};

export const encodeGetNotificationSoundPacket = (): Uint8Array => encodePacket(Command.NotificationSound, new Uint8Array([0]));

export const encodeGetPlayStatusPacket = (): Uint8Array => encodePacket(Command.GetPlayStatus);

/** Plays or pauses the music. */
export const encodeSetPlayStatusPacket = (playing: boolean): Uint8Array => encodePacket(Command.SetPlayStatus, new Uint8Array([playing ? 1 : 0]));

/** Previous or next track. */
export const encodeSkipTrackPacket = (next: boolean): Uint8Array => encodePacket(Command.SkipTrack, new Uint8Array([next ? 1 : 0]));

export const encodeGetHour24Packet = (): Uint8Array => encodePacket(Command.Hour24, new Uint8Array([QUERY]));

export const encodeSetHour24Packet = (enabled: boolean): Uint8Array => encodePacket(Command.Hour24, new Uint8Array([enabled ? 1 : 0]));

export const encodeGetFirmwarePacket = (): Uint8Array => encodePacket(Command.GetFirmware, new Uint8Array([0x00]));

/** Includes the display mode and brightness. */
export const encodeGetStatePacket = (): Uint8Array => encodePacket(Command.GetState);

/** In minutes, so 6 hours is 360. 0 is never. */
export const encodeSetAutoPowerOffPacket = (minutes: number): Uint8Array => {
  assertIntRange(minutes, 0, 0xffff, 'minutes');
  return encodePacket(Command.SetAutoPowerOff, new Uint8Array([minutes & 0xff, minutes >> 8]));
};

export const encodeGetAutoPowerOffPacket = (): Uint8Array => encodePacket(Command.GetAutoPowerOff);

/** Raw bytes, for display variants that display.ts doesn't cover. */
export const encodeSetBoxModePacket = (payload: Uint8Array): Uint8Array => encodePacket(Command.SetBoxMode, payload);
