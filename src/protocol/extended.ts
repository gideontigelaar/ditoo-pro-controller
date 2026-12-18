import { Command } from './command.js';
import { assertIntRange, assertUint8, encodePacket } from './packet.js';

/** Newer settings share opcode bd, with the setting in the next byte. */
export const ExtendedCommand = {
  SetClockFace: 0x14,
  GetClockFace: 0x15,
  ClearSlot: 0x16,
  ShowSlot: 0x17,
  RememberVolume: 0x19,
  AutoReconnect: 0x1a,
  ResetSettings: 0x25,
  SetLanguage: 0x26,
} as const;

/** In the speaker's order. */
export const LANGUAGES = ['en', 'zh-hans', 'zh-hant', 'ja', 'th', 'fr', 'it', 'he', 'es', 'de', 'ru', 'pt', 'ko', 'nl', 'uk', 'ms'] as const;

export type Language = (typeof LANGUAGES)[number];

export const languageIndex = (language: Language | number): number => {
  const index = typeof language === 'number' ? language : LANGUAGES.indexOf(language);
  assertIntRange(index, 0, LANGUAGES.length - 1, 'language');
  return index;
};

export const encodeExtendedPacket = (selector: number, params: Uint8Array = new Uint8Array(0)): Uint8Array => {
  assertUint8(selector, 'selector');
  const payload = new Uint8Array(1 + params.length);
  payload[0] = selector;
  payload.set(params, 1);
  return encodePacket(Command.Extended, payload);
};

export const encodeSetClockFacePacket = (clockId: number): Uint8Array => {
  assertIntRange(clockId, 0, 0xffff, 'clockId');
  return encodeExtendedPacket(ExtendedCommand.SetClockFace, new Uint8Array([clockId & 0xff, clockId >> 8]));
};

export const encodeGetClockFacePacket = (): Uint8Array => encodeExtendedPacket(ExtendedCommand.GetClockFace);

/** Resets all settings. */
export const encodeResetSettingsPacket = (): Uint8Array => encodeExtendedPacket(ExtendedCommand.ResetSettings);

export const encodeSetLanguagePacket = (language: Language | number): Uint8Array =>
  encodeExtendedPacket(ExtendedCommand.SetLanguage, new Uint8Array([languageIndex(language)]));

/** "Remember power on volume" in the app. */
export const encodeGetRememberVolumePacket = (): Uint8Array => encodeExtendedPacket(ExtendedCommand.RememberVolume, new Uint8Array([0xff]));

export const encodeSetRememberVolumePacket = (enabled: boolean): Uint8Array =>
  encodeExtendedPacket(ExtendedCommand.RememberVolume, new Uint8Array([enabled ? 1 : 0]));

/** "Bluetooth auto reconnect" in the app. */
export const encodeGetAutoReconnectPacket = (): Uint8Array => encodeExtendedPacket(ExtendedCommand.AutoReconnect, new Uint8Array([0xff]));

export const encodeSetAutoReconnectPacket = (enabled: boolean): Uint8Array =>
  encodeExtendedPacket(ExtendedCommand.AutoReconnect, new Uint8Array([enabled ? 1 : 0]));
