import { Command } from './command.js';
import { assertIntRange, encodePacket } from './packet.js';
import type { DeviceResponse } from './packet.js';
import { assertReply } from './replies.js';

/** The screen the speaker starts on. Marquee is "Atmosphere" in the app. */
export const StartupChannel = {
  Clock: 0,
  Light: 1,
  Cloud: 2,
  Visualizer: 4,
  Custom1: 5,
  Custom2: 6,
  Custom3: 7,
  Marquee: 8,
} as const;

/** 00 reads it, 01 and a channel sets it. */
export const encodeGetStartupChannelPacket = (): Uint8Array => encodePacket(Command.StartupChannel, new Uint8Array([0]));

export const encodeSetStartupChannelPacket = (channel: number): Uint8Array => {
  assertIntRange(channel, 0, StartupChannel.Marquee, 'channel');
  return encodePacket(Command.StartupChannel, new Uint8Array([1, channel]));
};

export const decodeStartupChannelReply = (response: DeviceResponse): number => {
  assertReply(response, Command.StartupChannel, 'getStartupChannel');

  if (response.data.length !== 1) {
    throw new Error(`getStartupChannel: unexpected reply length ${response.data.length}`);
  }

  return response.data[0] ?? 0;
};
