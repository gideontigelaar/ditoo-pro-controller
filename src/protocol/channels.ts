import { Command } from './command.js';
import { ExtendedCommand, encodeExtendedPacket } from './extended.js';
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
  const channels: readonly number[] = Object.values(StartupChannel);

  if (!channels.includes(channel)) {
    throw new RangeError(`channel must be one of ${channels.join(', ')}, got ${channel}`);
  }

  return encodePacket(Command.StartupChannel, new Uint8Array([1, channel]));
};

export const decodeStartupChannelReply = (response: DeviceResponse): number => {
  assertReply(response, Command.StartupChannel, 'getStartupChannel');

  if (response.data.length !== 1) {
    throw new Error(`getStartupChannel: unexpected reply length ${response.data.length}`);
  }

  return response.data[0] ?? 0;
};

const le16 = (value: number) => new Uint8Array([value & 0xff, value >> 8]);

/** "Periodic time display" in the app: seconds the Custom screen shows its design before the time. 0 is off. */
export const encodeSetPeriodicTimePacket = (seconds: number): Uint8Array => {
  assertIntRange(seconds, 0, 0xffff, 'seconds');
  return encodeExtendedPacket(ExtendedCommand.SetPeriodicTime, le16(seconds));
};

export const encodeGetPeriodicTimePacket = (): Uint8Array => encodeExtendedPacket(ExtendedCommand.GetPeriodicTime);

export const decodePeriodicTimeReply = (response: DeviceResponse): number => {
  assertReply(response, Command.Extended, 'getPeriodicTime');
  const [selector, low, high] = response.data;

  if (response.data.length !== 3 || selector !== ExtendedCommand.GetPeriodicTime || low === undefined || high === undefined) {
    throw new Error('getPeriodicTime: unexpected reply');
  }

  return low | (high << 8);
};

/** "Single animation play duration" in the app: seconds each design stays on Cloud, and the time on Custom. */
export const encodeSetPlayDurationPacket = (seconds: number): Uint8Array => {
  assertIntRange(seconds, 1, 0xffff, 'seconds');
  return encodeExtendedPacket(ExtendedCommand.PlayDuration, le16(seconds));
};
