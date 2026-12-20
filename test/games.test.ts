import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GAMES, GameKey, bytesToHex, encodeExitGamePacket, encodeGameGoPacket, encodeGameKeyPacket, encodeStartGamePacket } from '../dist/index.js';

describe('games', () => {
  it('start and leave a game by its id', () => {
    assert.equal(GAMES.length, 15);
    assert.equal(GAMES[GAMES.indexOf('Pixel Snake')], 'Pixel Snake');
    assert.equal(bytesToHex(encodeStartGamePacket(GAMES.indexOf('Pixel Snake') + 1)), '010500a00106ac0002');
    assert.equal(bytesToHex(encodeExitGamePacket()), '010500a00000a50002');
    assert.throws(() => encodeStartGamePacket(0), RangeError);
    assert.doesNotThrow(() => encodeStartGamePacket(GAMES.length));
    assert.throws(() => encodeStartGamePacket(GAMES.length + 1), RangeError);
  });

  it('press and release keys, with go on its own', () => {
    assert.equal(bytesToHex(encodeGameKeyPacket(GameKey.Left, true)), '01040017011c0002');
    assert.equal(bytesToHex(encodeGameKeyPacket(GameKey.Left, false)), '0104002101260002');
    assert.equal(bytesToHex(encodeGameGoPacket()), '010300888b0002');
    assert.throws(() => encodeGameKeyPacket(6, true), RangeError);
  });
});
