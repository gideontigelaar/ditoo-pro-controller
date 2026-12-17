import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ACK_BYTE, bytesToHex, checksum16, decodeResponse, encodePacket, encodeResponse, hexToBytes, parseResponseStream } from '../dist/index.js';

// Requests and replies captured from a Ditoo Pro on firmware 306007.
const FIRMWARE_REPLY = '010a000437550157ab0400a10102';
const STATE_REPLY = '011b00044655000000ff5000000001030000ff500006010000003535cd0302';

describe('hex helpers', () => {
  it('round-trips bytes, allows spaces and rejects bad input', () => {
    assert.equal(bytesToHex(new Uint8Array([0x00, 0x7f, 0xff])), '007fff');
    assert.deepEqual(hexToBytes('bd 19 FF'), new Uint8Array([0xbd, 0x19, 0xff]));
    assert.deepEqual(hexToBytes(''), new Uint8Array(0));
    assert.throws(() => hexToBytes('abc'), RangeError);
    assert.throws(() => hexToBytes('zz'), RangeError);
  });
});

describe('packet framing', () => {
  it('matches captured request frames', () => {
    assert.equal(bytesToHex(encodePacket(0x37, new Uint8Array([0x00]))), '01040037003b0002');
    assert.equal(bytesToHex(encodePacket(0x46)), '01030046490002');
    assert.equal(bytesToHex(encodePacket(0x09)), '010300090c0002');
    assert.equal(bytesToHex(encodePacket(0x2d, new Uint8Array([0xff]))), '0104002dff300102');
    assert.equal(bytesToHex(encodePacket(0xbd, hexToBytes('19ff'))), '010500bd19ffda0102');
    assert.equal(bytesToHex(encodePacket(0xb4)), '010300b4b70002');
  });

  it('rejects opcodes outside a byte', () => {
    assert.throws(() => encodePacket(256), RangeError);
    assert.throws(() => encodePacket(-1), RangeError);
  });

  it('wraps the checksum at 16 bits', () => {
    assert.equal(checksum16(new Uint8Array(300).fill(0xff)), (300 * 0xff) & 0xffff);
    assert.equal(checksum16(new Uint8Array(257).fill(0xff)), 0xffff);
    assert.equal(checksum16(new Uint8Array(258).fill(0xff)), 0xfe);
  });

  it('decodes accepted and rejected replies', () => {
    const firmware = decodeResponse(hexToBytes(FIRMWARE_REPLY));
    assert.equal(firmware.originalCommand, 0x37);
    assert.equal(firmware.ack, true);
    assert.deepEqual(firmware.data, hexToBytes('0157ab0400'));

    const rejected = decodeResponse(encodeResponse(0x09, 0x00));
    assert.equal(rejected.ack, false);
    assert.equal(rejected.ackByte, 0x00);
    assert.equal(rejected.data.length, 0);

    const echoed = decodeResponse(encodeResponse(0x09, ACK_BYTE, new Uint8Array([3])));
    assert.deepEqual(echoed.data, new Uint8Array([3]));
  });

  it('rejects corrupt replies', () => {
    const good = hexToBytes(FIRMWARE_REPLY);
    const badChecksum = good.slice();
    badChecksum[good.length - 3] = (good[good.length - 3] ?? 0) ^ 0xff;
    assert.throws(() => decodeResponse(badChecksum), /Checksum mismatch/);

    const badEnd = good.slice();
    badEnd[badEnd.length - 1] = 0x00;
    assert.throws(() => decodeResponse(badEnd), /Invalid end byte/);

    assert.throws(() => decodeResponse(good.subarray(0, 5)), /too short/);
    assert.throws(() => decodeResponse(encodePacket(0x37, new Uint8Array([0, 0]))), /Not a response/);
  });

  it('parses split and joined reply streams', () => {
    const firmware = hexToBytes(FIRMWARE_REPLY);
    const state = hexToBytes(STATE_REPLY);
    const joined = new Uint8Array(firmware.length + state.length);
    joined.set(firmware, 0);
    joined.set(state, firmware.length);

    const partial = parseResponseStream(joined.subarray(0, firmware.length + 4));
    assert.equal(partial.responses.length, 1);
    assert.equal(partial.remainder.length, 4);

    const all = parseResponseStream(joined);
    assert.deepEqual(
      all.responses.map((response) => response.originalCommand),
      [0x37, 0x46],
    );
    assert.equal(all.remainder.length, 0);

    assert.throws(() => parseResponseStream(new Uint8Array([0xff, 0x05, 0x00])), /Invalid response framing/);
  });
});
