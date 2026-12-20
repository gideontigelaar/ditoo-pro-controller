import { Command } from './command.js';
import { assertIntRange, encodePacket } from './packet.js';

/** Steps only: the speaker has no plain on/off and no readback. */
export const KeyboardLight = {
  Previous: 0x00,
  Next: 0x01,
  Toggle: 0x02,
} as const;

export type KeyboardLightAction = (typeof KeyboardLight)[keyof typeof KeyboardLight];

export const encodeKeyboardLightPacket = (action: number): Uint8Array => {
  assertIntRange(action, KeyboardLight.Previous, KeyboardLight.Toggle, 'action');
  return encodePacket(Command.KeyboardLight, new Uint8Array([action]));
};
