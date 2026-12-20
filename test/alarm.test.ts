import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ACK_BYTE,
  ALARM_SLOT_COUNT,
  AlarmDay,
  Command,
  bytesToHex,
  decodeAlarmsReply,
  decodeResponse,
  encodeAlarmPayload,
  encodeGetAlarmsPacket,
  encodePacket,
  encodeResponse,
  encodeSetAlarmPacket,
  hexToBytes,
} from '../dist/index.js';

// Ten slots from firmware 306007: slot 0 at 13:37, the rest unset.
const ALARMS =
  '00000d25000000000064' +
  '01000000000201000032' +
  '02000000000201000032' +
  '03000000000201000032' +
  '04000000000201000032' +
  '05000000000201000032' +
  '06000000000201000032' +
  '07000000000201000032' +
  '08000000000201000032' +
  '09000000000201000032';

describe('alarms', () => {
  it('decodes the captured slots', () => {
    assert.equal(bytesToHex(encodeGetAlarmsPacket()), '01030042450002');
    const alarms = decodeAlarmsReply(decodeResponse(encodeResponse(Command.GetAlarms, ACK_BYTE, hexToBytes(ALARMS))));
    assert.equal(alarms.length, ALARM_SLOT_COUNT);
    assert.deepEqual(alarms[0], {
      index: 0,
      enabled: false,
      hour: 13,
      minute: 37,
      repeat: 0,
      mode: 0,
      triggerMode: 0,
      fm: [0, 0],
      volume: 100,
    });
    assert.deepEqual(
      alarms.map((alarm) => alarm.index),
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    );
    assert.equal(alarms[1]?.triggerMode, 1);
    assert.equal(alarms[1]?.volume, 50);
  });

  it('encodes a slot in the app layout', () => {
    const alarm = {
      index: 2,
      enabled: true,
      hour: 7,
      minute: 30,
      repeat: AlarmDay.Monday + AlarmDay.Tuesday + AlarmDay.Wednesday + AlarmDay.Thursday + AlarmDay.Friday,
      mode: 3,
      triggerMode: 1,
      fm: [0x34, 0x12] as const,
      volume: 40,
    };
    assert.equal(alarm.repeat, 62);
    assert.deepEqual(encodeAlarmPayload(alarm), new Uint8Array([2, 1, 7, 30, 62, 3, 1, 0x34, 0x12, 40]));
    assert.deepEqual(encodeSetAlarmPacket(alarm), encodePacket(Command.SetAlarm, encodeAlarmPayload(alarm)));
    assert.throws(() => encodeAlarmPayload({ ...alarm, index: 10 }), RangeError);
    assert.throws(() => encodeAlarmPayload({ ...alarm, repeat: 128 }), RangeError);
    assert.throws(() => encodeAlarmPayload({ ...alarm, volume: 101 }), RangeError);
    assert.throws(() => encodeAlarmPayload({ ...alarm, mode: 256 }), RangeError);
  });

  it('rejects replies that are not whole slots', () => {
    const short = decodeResponse(encodeResponse(Command.GetAlarms, ACK_BYTE, hexToBytes('0000')));
    assert.throws(() => decodeAlarmsReply(short), /unexpected reply length/);
  });
});
