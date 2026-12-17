import { Command } from './command.js';
import { assertIntRange, encodePacket } from './packet.js';

export interface DeviceDateTime {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
}

/** The speaker has no time zone, so it gets local time. */
export const deviceDateTime = (date: Date = new Date()): DeviceDateTime => ({
  year: date.getFullYear(),
  month: date.getMonth() + 1,
  day: date.getDate(),
  hour: date.getHours(),
  minute: date.getMinutes(),
  second: date.getSeconds(),
});

export const encodeDateTimePayload = (dt: DeviceDateTime): Uint8Array => {
  assertIntRange(dt.year, 0, 9999, 'year');
  assertIntRange(dt.month, 1, 12, 'month');
  assertIntRange(dt.day, 1, 31, 'day');
  assertIntRange(dt.hour, 0, 23, 'hour');
  assertIntRange(dt.minute, 0, 59, 'minute');
  assertIntRange(dt.second, 0, 59, 'second');

  const check = new Date(Date.UTC(2000, 0, 1));
  check.setUTCFullYear(dt.year, dt.month - 1, dt.day);

  if (check.getUTCFullYear() !== dt.year || check.getUTCMonth() !== dt.month - 1 || check.getUTCDate() !== dt.day) {
    throw new RangeError(`Invalid calendar date: ${dt.year}-${dt.month}-${dt.day}`);
  }

  // The year's last two digits, then the century.
  return new Uint8Array([dt.year % 100, Math.trunc(dt.year / 100), dt.month, dt.day, dt.hour, dt.minute, dt.second]);
};

export const encodeSetDateTimePacket = (dt: DeviceDateTime | Date): Uint8Array =>
  encodePacket(Command.SetDateTime, encodeDateTimePayload(dt instanceof Date ? deviceDateTime(dt) : dt));
