import { Command } from './command.js';
import { assertIntRange, encodePacket } from './packet.js';

/** The built-in games. A game's id is its index plus 1. */
export const GAMES = [
  'Pixel Slot',
  'Pixel Dice',
  'Magic 8 Box',
  'Astro Battle',
  'Flappy Wings',
  'Pixel Snake',
  'Pixel Race',
  'Block Eliminator',
  'PixelFrog',
  'Gomoku',
  'Pixel Match',
  'Pixel Crush',
  'Pixel Fighter',
  'Pixel Bee',
  'Pixel Battle',
] as const;

/** Game buttons. Go has its own command. */
export const GameKey = {
  Left: 1,
  Right: 2,
  Up: 3,
  Down: 4,
  Action: 5,
} as const;

export type GameKeyValue = (typeof GameKey)[keyof typeof GameKey];

export const encodeStartGamePacket = (id: number): Uint8Array => {
  assertIntRange(id, 1, GAMES.length, 'id');
  return encodePacket(Command.Game, new Uint8Array([1, id]));
};

export const encodeExitGamePacket = (): Uint8Array => encodePacket(Command.Game, new Uint8Array([0, 0]));

export const encodeGameKeyPacket = (key: number, down: boolean): Uint8Array => {
  assertIntRange(key, 1, 5, 'key');
  return encodePacket(down ? Command.GameKeyDown : Command.GameKeyUp, new Uint8Array([key]));
};

export const encodeGameGoPacket = (): Uint8Array => encodePacket(Command.GameGo);
