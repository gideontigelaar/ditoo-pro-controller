import { Command } from './command.js';
import { encodePacket } from './packet.js';

export type TemperatureUnit = 'celsius' | 'fahrenheit';

export const encodeGetTemperatureUnitPacket = (): Uint8Array => encodePacket(Command.TemperatureUnit, new Uint8Array([0xff]));

export const encodeSetTemperatureUnitPacket = (unit: TemperatureUnit): Uint8Array =>
  encodePacket(Command.TemperatureUnit, new Uint8Array([unit === 'fahrenheit' ? 1 : 0]));
