import { Command } from './command.js';
import { assertIntRange, encodePacket } from './packet.js';

/** Opcode 72, with the tool first: 0 stopwatch, 1 scoreboard, 2 noise meter, 3 countdown. */
export const Stopwatch = {
  Pause: 0,
  Start: 1,
  Reset: 2,
} as const;

export type StopwatchAction = (typeof Stopwatch)[keyof typeof Stopwatch];

export const MAX_SCORE = 999;

export const encodeStopwatchPacket = (action: number): Uint8Array => {
  assertIntRange(action, 0, 2, 'action');
  return encodePacket(Command.Tool, new Uint8Array([0, action]));
};

/** There's no off. Show another screen to close it. */
export const encodeScoreboardPacket = (red: number, blue: number): Uint8Array => {
  assertIntRange(red, 0, MAX_SCORE, 'red');
  assertIntRange(blue, 0, MAX_SCORE, 'blue');
  return encodePacket(Command.Tool, new Uint8Array([1, 1, red & 0xff, red >> 8, blue & 0xff, blue >> 8]));
};

export const encodeNoiseMeterPacket = (on: boolean): Uint8Array => encodePacket(Command.Tool, new Uint8Array([2, on ? 1 : 2]));

/** Up to 59:59. */
export const encodeCountdownPacket = (minutes: number, seconds: number, on = true): Uint8Array => {
  assertIntRange(minutes, 0, 59, 'minutes');
  assertIntRange(seconds, 0, 59, 'seconds');
  return encodePacket(Command.Tool, new Uint8Array([3, on ? 1 : 0, minutes, seconds]));
};
