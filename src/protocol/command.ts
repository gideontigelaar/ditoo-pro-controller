// Names follow the Divoom app where it has one.
export const Command = {
  SetVolume: 0x08,
  GetVolume: 0x09,
  SetDateTime: 0x18,
  KeyboardLight: 0x23,
  TemperatureUnit: 0x2b,
  Hour24: 0x2d,
  // The speaker's ACK for each BLE envelope.
  TransportAck: 0x33,
  GetFirmware: 0x37,
  GetAlarms: 0x42,
  SetAlarm: 0x43,
  SetBoxMode: 0x45,
  GetState: 0x46,
  Tool: 0x72,
  SetBrightness: 0x74,
  Animation: 0x8b,
  // Stores pictures in a Custom slot.
  UserDefine: 0x8c,
  SetAutoPowerOff: 0xab,
  GetAutoPowerOff: 0xac,
  // The speaker's answer when it is ready for a slot's data.
  UserGif: 0xb1,
  Extended: 0xbd,
} as const;

export type CommandCode = (typeof Command)[keyof typeof Command];
