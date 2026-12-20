import type { RgbColor } from '../format/frame.js';
import { Command } from './command.js';
import { assertIntRange, assertUint8, encodePacket } from './packet.js';

export interface SleepOptions {
  /** 1 to 255. The speaker turns off after this. */
  readonly minutes: number;
  /** 0 to 100. */
  readonly volume?: number;
  readonly color?: RgbColor;
  /** 0 to 100. */
  readonly brightness?: number;
  /** The sound, by number. 0 is silent and the default, 1 to 24 all differ, some higher ones work too. */
  readonly mode?: number;
}

/** Minutes, mode, on, two unused bytes, volume, colour and brightness. */
export const encodeSleepPacket = (options: SleepOptions, on = true): Uint8Array => {
  const { minutes, volume = 50, color = [255, 140, 0], brightness = 50, mode = 0 } = options;
  assertIntRange(minutes, 1, 255, 'minutes');
  assertIntRange(volume, 0, 100, 'volume');
  assertIntRange(brightness, 0, 100, 'brightness');
  assertUint8(mode, 'mode');
  color.forEach((channel, i) => assertUint8(channel, `color[${i}]`));
  return encodePacket(Command.Sleep, new Uint8Array([minutes, mode, on ? 1 : 0, 0, 0, volume, ...color, brightness]));
};
