import type { RgbColor } from '../format/frame.js';
import { Command } from './command.js';
import { assertIntRange, assertUint8, encodePacket } from './packet.js';

/** Screens as getState reports them. 6 is an upload. */
export const DisplayMode = {
  Clock: 0,
  Light: 1,
  Cloud: 2,
  Visualizer: 4,
  Custom: 5,
} as const;

export type DisplayModeValue = (typeof DisplayMode)[keyof typeof DisplayMode];

/** Styles past 18 show nothing. Some of them move with sound. */
export const MAX_CLOCK_STYLE = 18;

/** What the clock screen cycles through besides the time. */
export interface ClockExtras {
  readonly weather?: boolean;
  readonly temperature?: boolean;
  readonly date?: boolean;
}

/** Without a colour the speaker keeps its last one, which can be dark. */
export const encodeShowClockPacket = (hour24: boolean, style = 0, color: RgbColor = [255, 255, 255], extras: ClockExtras = {}): Uint8Array => {
  assertIntRange(style, 0, MAX_CLOCK_STYLE, 'style');
  color.forEach((channel, i) => assertUint8(channel, `color[${i}]`));
  const [r, g, b] = color;
  const flags = [extras.weather, extras.temperature, extras.date].map((on) => (on ? 1 : 0));
  return encodePacket(Command.SetBoxMode, new Uint8Array([DisplayMode.Clock, hour24 ? 1 : 0, style, 1, ...flags, r, g, b]));
};

/** The effects as the app names them. Plain shows the colour, the others ignore it. */
export const LightEffect = {
  Plain: 0,
  Love: 1,
  Plants: 2,
  Mosquito: 3,
  Sleep: 4,
} as const;

/** 5 is a deep orange the app doesn't offer. */
export const MAX_LIGHT_EFFECT = 5;

/** Colour, brightness, effect and power. Also sets the screen brightness. */
export const encodeShowLightPacket = (color: RgbColor, brightness: number, effect = 0): Uint8Array => {
  color.forEach((channel, i) => assertUint8(channel, `color[${i}]`));
  assertIntRange(brightness, 0, 100, 'brightness');
  assertIntRange(effect, 0, MAX_LIGHT_EFFECT, 'effect');
  const [r, g, b] = color;
  return encodePacket(Command.SetBoxMode, new Uint8Array([DisplayMode.Light, r, g, b, brightness, effect, 1, 0, 0, 0]));
};

/** The light screen with power at 00, which turns the screen off. */
export const encodeScreenOffPacket = (brightness: number): Uint8Array => {
  assertIntRange(brightness, 0, 100, 'brightness');
  return encodePacket(Command.SetBoxMode, new Uint8Array([DisplayMode.Light, 0, 0, 0, brightness, 0, 0, 0, 0, 0]));
};

export const encodeShowCloudPacket = (): Uint8Array => encodePacket(Command.SetBoxMode, new Uint8Array([DisplayMode.Cloud]));

/** The 12 visualisers in the app. */
export const MAX_VISUALIZER = 11;

/** Moves with sound once music plays. */
export const encodeShowVisualizerPacket = (index = 0): Uint8Array => {
  assertIntRange(index, 0, MAX_VISUALIZER, 'index');
  return encodePacket(Command.SetBoxMode, new Uint8Array([DisplayMode.Visualizer, index, 0, 0, 0, 0, 0, 0, 0, 0]));
};

export const encodeShowCustomPacket = (): Uint8Array => encodePacket(Command.SetBoxMode, new Uint8Array([DisplayMode.Custom]));

/** The title of the song that plays. */
export const encodeShowLyricsPacket = (): Uint8Array => encodePacket(Command.SetBoxMode, new Uint8Array([6, 0, 0, 0]));

/** Icons 0 to 23, like a phone notification. */
export const MAX_NOTIFICATION = 23;

export const encodeNotificationPacket = (icon: number): Uint8Array => {
  assertIntRange(icon, 0, MAX_NOTIFICATION, 'icon');
  return encodePacket(Command.Notification, new Uint8Array([icon]));
};
