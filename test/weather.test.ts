import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Command, DitooClient, MockTransport, Weather, encodePacket, encodeSetWeatherPacket } from '../dist/index.js';

describe('weather', () => {
  it('sends the temperature as a signed byte with the icon', async () => {
    assert.deepEqual(encodeSetWeatherPacket(21, Weather.Clear), encodePacket(Command.SetWeather, new Uint8Array([21, 1])));
    assert.deepEqual(encodeSetWeatherPacket(-5.4, Weather.Snow), encodePacket(Command.SetWeather, new Uint8Array([0xfb, 8])));
    assert.deepEqual(encodeSetWeatherPacket(-128, Weather.Mist), encodePacket(Command.SetWeather, new Uint8Array([0x80, 9])));
    assert.throws(() => encodeSetWeatherPacket(128, Weather.Clear), RangeError);
    assert.throws(() => encodeSetWeatherPacket(20, 0), RangeError);
    assert.throws(() => encodeSetWeatherPacket(20, 10), RangeError);

    const transport = new MockTransport();
    const client = new DitooClient(transport);
    await client.connect();
    await client.setWeather(19.6, Weather.FewClouds);
    assert.deepEqual(transport.sent.at(-1), encodeSetWeatherPacket(20, 2));
    client.dispose();
  });
});
