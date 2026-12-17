// Names follow the Divoom app where it has one.
export const Command = {
  SetVolume: 0x08,
  GetVolume: 0x09,
  SetDateTime: 0x18,
  KeyboardLight: 0x23,
  Hour24: 0x2d,
  SetBrightness: 0x74,
} as const;

export type CommandCode = (typeof Command)[keyof typeof Command];
