import { Command } from './command.js';
import { assertIntRange, encodePacket } from './packet.js';

/** Icons as the app numbers them. Its night icons look the same on the Ditoo Pro, so they're left out. */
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

/** Always in Celsius, the speaker converts it when set to Fahrenheit. */
export const encodeSetWeatherPacket = (celsius: number, icon: number): Uint8Array => {
  const rounded = Math.round(celsius);
  assertIntRange(rounded, -128, 127, 'celsius');
  assertIntRange(icon, Weather.Clear, Weather.Mist, 'icon');
  return encodePacket(Command.SetWeather, new Uint8Array([rounded & 0xff, icon]));
};
