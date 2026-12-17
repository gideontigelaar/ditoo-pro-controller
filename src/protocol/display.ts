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

// Styles past 18 show nothing. Some of them move with sound.
export const MAX_CLOCK_STYLE = 18;

// Without a colour the speaker keeps its last one, which can be dark.
export const encodeShowClockPacket = (hour24: boolean, style = 0, color: RgbColor = [255, 255, 255]): Uint8Array => {
  assertIntRange(style, 0, MAX_CLOCK_STYLE, 'style');
  color.forEach((channel, i) => assertUint8(channel, `color[${i}]`));
  const [r, g, b] = color;
  return encodePacket(Command.SetBoxMode, new Uint8Array([DisplayMode.Clock, hour24 ? 1 : 0, style, 1, 0, 0, 0, r, g, b]));
};

// Also sets the screen brightness.
export const encodeShowLightPacket = (color: RgbColor, brightness: number): Uint8Array => {
  color.forEach((channel, i) => assertUint8(channel, `color[${i}]`));
  assertIntRange(brightness, 0, 100, 'brightness');
  const [r, g, b] = color;
  return encodePacket(Command.SetBoxMode, new Uint8Array([DisplayMode.Light, 2, r, g, b, brightness, 1, 0, 0, 0]));
};

// The light screen with its power byte at 00, which turns the screen off. Any show packet turns it back on.
export const encodeScreenOffPacket = (brightness: number): Uint8Array => {
  assertIntRange(brightness, 0, 100, 'brightness');
  return encodePacket(Command.SetBoxMode, new Uint8Array([DisplayMode.Light, 2, 0, 0, 0, brightness, 0, 0, 0, 0]));
};

export const encodeShowCloudPacket = (): Uint8Array => encodePacket(Command.SetBoxMode, new Uint8Array([DisplayMode.Cloud]));

// Moves with sound once music plays.
export const encodeShowVisualizerPacket = (index = 0): Uint8Array => {
  assertUint8(index, 'index');
  return encodePacket(Command.SetBoxMode, new Uint8Array([DisplayMode.Visualizer, index, 0, 0, 0, 0, 0, 0, 0, 0]));
};

export const encodeShowCustomPacket = (): Uint8Array => encodePacket(Command.SetBoxMode, new Uint8Array([DisplayMode.Custom]));
