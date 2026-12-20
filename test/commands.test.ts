import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  Command,
  KeyboardLight,
  MAX_BRIGHTNESS,
  MAX_VOLUME,
  bytesToHex,
  deviceDateTime,
  encodeDateTimePayload,
  encodeGetHour24Packet,
  encodeGetPlayStatusPacket,
  encodeGetVolumePacket,
  encodeKeyboardLightPacket,
  encodePacket,
  encodeSetBrightnessPacket,
  encodeSetDateTimePacket,
  encodeSetHour24Packet,
  encodeSetPlayStatusPacket,
  encodeSetVolumePacket,
  encodeSkipTrackPacket,
} from '../dist/index.js';

const packet = (command: number, ...payload: number[]) => encodePacket(command, new Uint8Array(payload));

describe('device commands', () => {
  it('encodes brightness from 0 to 100', () => {
    assert.deepEqual(encodeSetBrightnessPacket(0), packet(Command.SetBrightness, 0));
    assert.deepEqual(encodeSetBrightnessPacket(MAX_BRIGHTNESS), packet(Command.SetBrightness, 100));
    assert.throws(() => encodeSetBrightnessPacket(101), RangeError);
    assert.throws(() => encodeSetBrightnessPacket(1.5), RangeError);
  });

  it('encodes volume from 0 to 15', () => {
    assert.equal(MAX_VOLUME, 15);
    assert.deepEqual(encodeSetVolumePacket(15), packet(Command.SetVolume, 15));
    assert.throws(() => encodeSetVolumePacket(16), RangeError);
    assert.throws(() => encodeSetVolumePacket(-1), RangeError);
    assert.equal(bytesToHex(encodeGetVolumePacket()), '010300090c0002');
    assert.equal(bytesToHex(encodeGetPlayStatusPacket()), '0103000b0e0002');
  });

  it('skips to the previous or next track', () => {
    assert.equal(bytesToHex(encodeSkipTrackPacket(false)), '0104001200160002');
    assert.equal(bytesToHex(encodeSkipTrackPacket(true)), '0104001201170002');
  });

  it('encodes play status and the 24-hour clock', () => {
    assert.deepEqual(encodeSetPlayStatusPacket(true), packet(Command.SetPlayStatus, 1));
    assert.deepEqual(encodeSetPlayStatusPacket(false), packet(Command.SetPlayStatus, 0));
    assert.equal(bytesToHex(encodeGetHour24Packet()), '0104002dff300102');
    assert.deepEqual(encodeSetHour24Packet(true), packet(Command.Hour24, 1));
  });

  it('steps the keyboard light with 00, 01 and 02', () => {
    assert.deepEqual(encodeKeyboardLightPacket(KeyboardLight.Previous), packet(Command.KeyboardLight, 0));
    assert.deepEqual(encodeKeyboardLightPacket(KeyboardLight.Next), packet(Command.KeyboardLight, 1));
    assert.deepEqual(encodeKeyboardLightPacket(KeyboardLight.Toggle), packet(Command.KeyboardLight, 2));
    assert.throws(() => encodeKeyboardLightPacket(3), RangeError);
  });

  it('splits the year and checks calendar dates', () => {
    const dt = { year: 2026, month: 12, day: 17, hour: 8, minute: 5, second: 9 };
    assert.deepEqual(encodeDateTimePayload(dt), new Uint8Array([26, 20, 12, 17, 8, 5, 9]));
    assert.deepEqual(encodeSetDateTimePacket(new Date(2026, 11, 17, 8, 5, 9)), encodeSetDateTimePacket(dt));
    assert.deepEqual(deviceDateTime(new Date(2024, 1, 29, 23, 59, 58)), {
      year: 2024,
      month: 2,
      day: 29,
      hour: 23,
      minute: 59,
      second: 58,
    });
    assert.throws(() => encodeDateTimePayload({ ...dt, month: 2, day: 29, year: 2026 }), /Invalid calendar date/);
    assert.throws(() => encodeDateTimePayload({ ...dt, month: 4, day: 31 }), /Invalid calendar date/);
    assert.throws(() => encodeDateTimePayload({ ...dt, hour: 24 }), RangeError);
  });
});
