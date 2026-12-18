import { Command } from './command.js';
import { assertIntRange, assertUint8, encodePacket } from './packet.js';

/** Icons as the app numbers them. Add NIGHT for the night version. */
export const Weather = {
  Clear: 1,
  FewClouds: 2,
  ScatteredClouds: 3,
  BrokenClouds: 4,
  ShowerRain: 5,
  Rain: 6,
  Thunderstorm: 7,
  Snow: 8,
  Mist: 9,
} as const;

export const NIGHT = 9;

/** Always in Celsius, the speaker converts it when set to Fahrenheit. */
export const encodeSetWeatherPacket = (celsius: number, icon: number): Uint8Array => {
  const rounded = Math.round(celsius);
  assertIntRange(rounded, -128, 127, 'celsius');
  assertUint8(icon, 'icon');
  return encodePacket(Command.SetWeather, new Uint8Array([rounded & 0xff, icon]));
};
