/** Names follow the Divoom app where it has one. */
export const Command = {
  SetVolume: 0x08,
  GetVolume: 0x09,
  SetPlayStatus: 0x0a,
  GetPlayStatus: 0x0b,
  SkipTrack: 0x12,
  GameKeyDown: 0x17,
  SetDateTime: 0x18,
  GameKeyUp: 0x21,
  KeyboardLight: 0x23,
  TemperatureUnit: 0x2b,
  Hour24: 0x2d,
  /** The speaker's ACK for each BLE envelope. */
  TransportAck: 0x33,
  GetFirmware: 0x37,
  Sleep: 0x40,
  GetAlarms: 0x42,
  SetAlarm: 0x43,
  /** A still picture. */
  SetBoxColor: 0x44,
  SetBoxMode: 0x45,
  GetState: 0x46,
  SetWeather: 0x5f,
  MarqueeFrame: 0x6c,
  Marquee: 0x6e,
  Tool: 0x72,
  SetBrightness: 0x74,
  MarqueeFont: 0x7c,
  MarqueeText: 0x86,
  GameGo: 0x88,
  StartupChannel: 0x8a,
  Animation: 0x8b,
  /** Stores pictures in a Custom slot. */
  UserDefine: 0x8c,
  Game: 0xa0,
  SetAutoPowerOff: 0xab,
  GetAutoPowerOff: 0xac,
  /** The speaker's answer when it is ready for a slot's data. */
  UserGif: 0xb1,
  /** 00 reads it, 01 and a value sets it. */
  NotificationSound: 0xbb,
  Extended: 0xbd,
} as const;

export type CommandCode = (typeof Command)[keyof typeof Command];
