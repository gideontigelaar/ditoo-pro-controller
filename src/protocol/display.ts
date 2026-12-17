import type { RgbColor } from '../format/frame.js';
import { Command } from './command.js';
import { assertIntRange, assertUint8, encodePacket } from './packet.js';

// The screens the speaker's own buttons cycle through, as getState reports them. 6 is an upload.
export const DisplayMode = {
  Clock: 0,
  Light: 1,
  Cloud: 2,
  Visualizer: 4,
  Custom: 5,
} as const;

export type DisplayModeValue = (typeof DisplayMode)[keyof typeof DisplayMode];

export const encodeShowClockPacket = (hour24: boolean): Uint8Array =>
  encodePacket(Command.SetBoxMode, new Uint8Array([DisplayMode.Clock, hour24 ? 1 : 0, 0, 1, 0, 0, 0]));

// Also sets the screen brightness.
export const encodeShowLightPacket = (color: RgbColor, brightness: number): Uint8Array => {
  color.forEach((channel, i) => assertUint8(channel, `color[${i}]`));
  assertIntRange(brightness, 0, 100, 'brightness');
  const [r, g, b] = color;
  return encodePacket(Command.SetBoxMode, new Uint8Array([DisplayMode.Light, 2, r, g, b, brightness, 1, 0, 0, 0]));
};

export const encodeShowCloudPacket = (): Uint8Array => encodePacket(Command.SetBoxMode, new Uint8Array([DisplayMode.Cloud]));

// Moves with sound once music plays.
export const encodeShowVisualizerPacket = (index = 0): Uint8Array => {
  assertUint8(index, 'index');
  return encodePacket(Command.SetBoxMode, new Uint8Array([DisplayMode.Visualizer, index, 0, 0, 0, 0, 0, 0, 0, 0]));
};

export const encodeShowCustomPacket = (): Uint8Array => encodePacket(Command.SetBoxMode, new Uint8Array([DisplayMode.Custom]));
