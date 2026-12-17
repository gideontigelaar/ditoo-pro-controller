import { Command } from './command.js';
import type { DeviceResponse } from './packet.js';

export interface DeviceState {
  readonly mode: number;
  readonly brightness: number;
  /** Raw bytes, as only mode and brightness are known. */
  readonly data: Uint8Array;
}

const hex = (value: number) => `0x${value.toString(16).padStart(2, '0')}`;

export const assertReply = (response: DeviceResponse, command: number, label: string): void => {
  if (response.originalCommand !== command) {
    throw new Error(`${label}: expected a reply to ${hex(command)}, got ${hex(response.originalCommand)}`);
  }

  if (!response.ack) {
    throw new Error(`${label}: the speaker rejected it (status ${hex(response.ackByte)})`);
  }
};

/** A count, then an LE32 version each: 01 57 ab 04 00 is 306007. */
export const decodeFirmwareReply = (response: DeviceResponse): number[] => {
  assertReply(response, Command.GetFirmware, 'getFirmware');
  const d = response.data;
  const count = d[0] ?? 0;

  if (d.length !== 1 + count * 4) {
    throw new Error(`getFirmware: unexpected reply length ${d.length}`);
  }

  const view = new DataView(d.buffer, d.byteOffset, d.byteLength);
  return Array.from({ length: count }, (_, i) => view.getUint32(1 + i * 4, true));
};

export const decodeStateReply = (response: DeviceResponse): DeviceState => {
  assertReply(response, Command.GetState, 'getState');
  const d = response.data;

  if (d.length < 11) {
    throw new Error(`getState: unexpected reply length ${d.length}`);
  }

  return { mode: d[0] ?? 0, brightness: d[10] ?? 0, data: d.slice() };
};

export const decodeVolumeReply = (response: DeviceResponse): number => {
  assertReply(response, Command.GetVolume, 'getVolume');

  if (response.data.length !== 1) {
    throw new Error(`getVolume: unexpected reply length ${response.data.length}`);
  }

  return response.data[0] ?? 0;
};

/** Settings read with ff answer 00 or 01. */
export const decodeFlagReply = (response: DeviceResponse, command: number, label: string): boolean => {
  assertReply(response, command, label);
  const [flag] = response.data;

  if (response.data.length !== 1 || (flag !== 0 && flag !== 1)) {
    throw new Error(`${label}: expected 00 or 01, got ${response.data.length} bytes`);
  }

  return flag === 1;
};

/** Extended settings echo their selector first. */
export const decodeExtendedFlagReply = (response: DeviceResponse, selector: number, label: string): boolean => {
  assertReply(response, Command.Extended, label);
  const [echo, flag] = response.data;

  if (response.data.length !== 2 || echo !== selector || (flag !== 0 && flag !== 1)) {
    throw new Error(`${label}: unexpected reply`);
  }

  return flag === 1;
};

export const decodeAutoPowerOffReply = (response: DeviceResponse): number => {
  assertReply(response, Command.GetAutoPowerOff, 'getAutoPowerOff');
  const [low, high] = response.data;

  if (response.data.length !== 2 || low === undefined || high === undefined) {
    throw new Error(`getAutoPowerOff: unexpected reply length ${response.data.length}`);
  }

  return low | (high << 8);
};

export const decodeClockFaceReply = (response: DeviceResponse, selector: number): number => {
  assertReply(response, Command.Extended, 'getClockFace');
  const [echo, low, high] = response.data;

  if (response.data.length < 3 || echo !== selector || low === undefined || high === undefined) {
    throw new Error('getClockFace: unexpected reply');
  }

  return low | (high << 8);
};
