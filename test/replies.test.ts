import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ACK_BYTE,
  Command,
  ExtendedCommand,
  LANGUAGES,
  bytesToHex,
  decodeAutoPowerOffReply,
  decodeClockFaceReply,
  decodeExtendedFlagReply,
  decodeFirmwareReply,
  decodeFlagReply,
  decodeResponse,
  decodeStateReply,
  decodeVolumeReply,
  encodeExtendedPacket,
  encodeGetAutoPowerOffPacket,
  encodeGetAutoReconnectPacket,
  encodeGetClockFacePacket,
  encodeGetFirmwarePacket,
  encodeGetRememberVolumePacket,
  encodeGetSdStatusPacket,
  encodeGetStatePacket,
  encodeResetSettingsPacket,
  encodeResponse,
  encodeSetAutoPowerOffPacket,
  encodeSetClockFacePacket,
  encodeSetLanguagePacket,
  encodeSetRememberVolumePacket,
  hexToBytes,
  languageIndex,
} from '../dist/index.js';

const reply = (command: number, dataHex: string, ack = ACK_BYTE) => decodeResponse(encodeResponse(command, ack, hexToBytes(dataHex)));

describe('queries', () => {
  it('match captured request frames', () => {
    assert.equal(bytesToHex(encodeGetFirmwarePacket()), '01040037003b0002');
    assert.equal(bytesToHex(encodeGetStatePacket()), '01030046490002');
    assert.equal(bytesToHex(encodeGetSdStatusPacket()), '010300b4b70002');
    assert.equal(bytesToHex(encodeGetRememberVolumePacket()), '010500bd19ffda0102');
    assert.equal(bytesToHex(encodeGetAutoReconnectPacket()), '010500bd1affdb0102');
  });
});

describe('replies', () => {
  it('decode firmware, state and volume', () => {
    // Captured on firmware 306007.
    assert.deepEqual(decodeFirmwareReply(reply(Command.GetFirmware, '0157ab0400')), [306007]);

    const state = decodeStateReply(reply(Command.GetState, '000000ff5000000001030000ff50000601000000286e'));
    assert.equal(state.mode, 0);
    assert.equal(state.brightness, 0);
    assert.equal(state.data.length, 22);

    assert.equal(decodeVolumeReply(reply(Command.GetVolume, '03')), 3);
  });

  it('decode flags and the clock face', () => {
    assert.equal(decodeFlagReply(reply(Command.Hour24, '00'), Command.Hour24, 'getHour24'), false);
    assert.equal(decodeFlagReply(reply(Command.Hour24, '01'), Command.Hour24, 'getHour24'), true);
    assert.equal(decodeExtendedFlagReply(reply(Command.Extended, '1901'), ExtendedCommand.RememberVolume, 'getRememberVolume'), true);
    assert.equal(decodeExtendedFlagReply(reply(Command.Extended, '1a00'), ExtendedCommand.AutoReconnect, 'getAutoReconnect'), false);
    assert.equal(decodeClockFaceReply(reply(Command.Extended, '151e00'), ExtendedCommand.GetClockFace), 30);
  });

  it('reject refused, mismatched and malformed replies', () => {
    assert.throws(() => decodeVolumeReply(reply(Command.GetVolume, '', 0x00)), /rejected/);
    assert.throws(() => decodeVolumeReply(reply(Command.GetState, '03')), /expected a reply to 0x09/);
    assert.throws(() => decodeFirmwareReply(reply(Command.GetFirmware, '0257ab0400')), /length/);
    assert.throws(() => decodeFlagReply(reply(Command.Hour24, '02'), Command.Hour24, 'getHour24'), /00 or 01/);
    assert.throws(() => decodeExtendedFlagReply(reply(Command.Extended, '1901'), ExtendedCommand.AutoReconnect, 'getAutoReconnect'), /unexpected reply/);
  });
});

describe('auto power off', () => {
  // Sent from the playground. The app showed 6 hr while the speaker read 360.
  it('counts minutes', () => {
    assert.equal(bytesToHex(encodeSetAutoPowerOffPacket(360)), '010500ab6801190102');
    assert.equal(bytesToHex(encodeSetAutoPowerOffPacket(180)), '010500abb400640102');
    assert.equal(bytesToHex(encodeGetAutoPowerOffPacket()), '010300acaf0002');
    assert.equal(decodeAutoPowerOffReply(reply(Command.GetAutoPowerOff, '6801')), 360);
    assert.throws(() => encodeSetAutoPowerOffPacket(0x10000), RangeError);
    assert.throws(() => decodeAutoPowerOffReply(reply(Command.GetAutoPowerOff, '68')), /length/);
  });
});

describe('extended settings', () => {
  it('put the selector in front of the payload', () => {
    assert.equal(bytesToHex(encodeExtendedPacket(0x19, new Uint8Array([0xff]))), '010500bd19ffda0102');
    assert.deepEqual(encodeSetClockFacePacket(0x0123), encodeExtendedPacket(0x14, new Uint8Array([0x23, 0x01])));
    assert.deepEqual(encodeGetClockFacePacket(), encodeExtendedPacket(0x15));
    assert.deepEqual(encodeSetRememberVolumePacket(false), encodeExtendedPacket(0x19, new Uint8Array([0])));
    assert.throws(() => encodeSetClockFacePacket(0x10000), RangeError);
    assert.equal(bytesToHex(encodeResetSettingsPacket()), '010400bd25e60002');
  });

  it('look up languages by code or number', () => {
    assert.equal(LANGUAGES.length, 16);
    assert.equal(languageIndex('en'), 0);
    assert.equal(languageIndex('nl'), 13);
    assert.equal(languageIndex(4), 4);
    assert.deepEqual(encodeSetLanguagePacket('nl'), encodeExtendedPacket(0x26, new Uint8Array([13])));
    assert.throws(() => languageIndex(16), RangeError);
  });
});
