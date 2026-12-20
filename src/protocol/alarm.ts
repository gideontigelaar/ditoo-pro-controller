import { Command } from './command.js';
import { assertIntRange, assertUint8, encodePacket } from './packet.js';
import type { DeviceResponse } from './packet.js';
import { assertReply } from './replies.js';

export const ALARM_SLOT_COUNT = 10;
export const ALARM_SLOT_BYTES = 10;

/** Add up the days to repeat on: 62 is Monday to Friday, 0 rings once. */
export const AlarmDay = {
  Sunday: 1,
  Monday: 2,
  Tuesday: 4,
  Wednesday: 8,
  Thursday: 16,
  Friday: 32,
  Saturday: 64,
} as const;

export interface AlarmConfig {
  readonly index: number;
  readonly enabled: boolean;
  readonly hour: number;
  readonly minute: number;
  readonly repeat: number;
  /** The sound and its picture, by number. */
  readonly mode: number;
  /** Not decoded yet, so keep what the speaker reports. */
  readonly triggerMode: number;
  readonly fm: readonly [number, number];
  readonly volume: number;
}

export const encodeAlarmPayload = (alarm: AlarmConfig): Uint8Array => {
  assertIntRange(alarm.index, 0, ALARM_SLOT_COUNT - 1, 'index');
  assertIntRange(alarm.hour, 0, 23, 'hour');
  assertIntRange(alarm.minute, 0, 59, 'minute');
  assertIntRange(alarm.repeat, 0, 0x7f, 'repeat');
  assertUint8(alarm.mode, 'mode');
  assertUint8(alarm.triggerMode, 'triggerMode');
  assertUint8(alarm.fm[0], 'fm[0]');
  assertUint8(alarm.fm[1], 'fm[1]');
  assertIntRange(alarm.volume, 0, 100, 'volume');

  return new Uint8Array([
    alarm.index,
    alarm.enabled ? 1 : 0,
    alarm.hour,
    alarm.minute,
    alarm.repeat,
    alarm.mode,
    alarm.triggerMode,
    alarm.fm[0],
    alarm.fm[1],
    alarm.volume,
  ]);
};

/** Replaces the whole slot. */
export const encodeSetAlarmPacket = (alarm: AlarmConfig): Uint8Array => encodePacket(Command.SetAlarm, encodeAlarmPayload(alarm));

export const encodeGetAlarmsPacket = (): Uint8Array => encodePacket(Command.GetAlarms);

export const decodeAlarmSlot = (bytes: Uint8Array, offset = 0): AlarmConfig => {
  if (bytes.length - offset < ALARM_SLOT_BYTES) {
    throw new Error(`Alarm slot too short: expected ${ALARM_SLOT_BYTES} bytes, got ${bytes.length - offset}`);
  }

  const at = (i: number) => bytes[offset + i] ?? 0;
  return {
    index: at(0),
    enabled: at(1) !== 0,
    hour: at(2),
    minute: at(3),
    repeat: at(4),
    mode: at(5),
    triggerMode: at(6),
    fm: [at(7), at(8)],
    volume: at(9),
  };
};

export const decodeAlarmsReply = (response: DeviceResponse): AlarmConfig[] => {
  assertReply(response, Command.GetAlarms, 'getAlarms');
  const d = response.data;

  if (d.length === 0 || d.length % ALARM_SLOT_BYTES !== 0) {
    throw new Error(`getAlarms: unexpected reply length ${d.length}`);
  }

  const alarms: AlarmConfig[] = [];

  for (let offset = 0; offset < d.length; offset += ALARM_SLOT_BYTES) {
    alarms.push(decodeAlarmSlot(d, offset));
  }

  return alarms;
};
