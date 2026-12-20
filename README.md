# Ditoo Pro Controller
A Divoom Ditoo Pro controller using Web Bluetooth. Sends pictures, animations and text, and controls the clock, tools, games and settings from the browser, without the Divoom app. It has no dependencies and comes with TypeScript types.

Tested on a Ditoo Pro with firmware 306006.

## Requirements
- Chrome, Edge or another Chromium browser, on Windows, macOS, ChromeOS or Android
- A page on https or localhost
- On Linux, `chrome://flags/#enable-experimental-web-platform-features` turned on

Safari and Firefox don't have Web Bluetooth.

## Install
```bash
npm install github:gideontigelaar/ditoo-pro-controller
```

Add a release tag, like `#v1.1.0`, to stay on one version. npm 12 and newer refuse packages from GitHub unless your project's `.npmrc` has `allow-git=root`.

## Use
Connecting needs a click. In the browser's chooser, pick DitooPro-Light.
```ts
import { DitooClient, KeyboardLight, WebBluetoothTransport, requestDitooDevice } from 'ditoo-pro-controller';

const speaker = await requestDitooDevice();
const client = new DitooClient(new WebBluetoothTransport(speaker));
client.onDisconnect(() => {
  // Show it, or call client.connect() again.
});
await client.connect();

await client.setBrightness(60);
await client.setVolume(8);
await client.setDateTime();
await client.setKeyboardLight(KeyboardLight.Next);

await client.sendImage(canvas.getContext('2d').getImageData(0, 0, 16, 16).data);
await client.sendText('Hello');
```

Commands run one at a time, in the order they were made. An upload counts as one command, so a status read waits until it's done. Uploads take `onProgress` and an `AbortSignal`. After an abort the speaker shows the frames it already has. A command fails when the speaker refuses it, doesn't answer in time or the link drops.

For tests without a speaker, `MockTransport` records what the client sends and plays back replies.

## What it does
| | Methods |
| --- | --- |
| Connection | `connect`, `disconnect`, `connected`, `onDisconnect`, `onResponse`, `onError`, `dispose` |
| Pictures | `sendImage`, `sendFrames`, `sendText`, `sendAnimation` |
| Speaker text | `showMarquee`, scrolled by the speaker itself at a speed from 1 (slow) to 30 (fast) |
| Stills | `sendStill`, without the loading icon |
| Custom slots | `saveSlot`, `showSlot`, `clearSlot` |
| Display | `showClock` (style 0 to 18, colour, weather, temperature and date), `showLight` (colour or a `LightEffect`), `showCloud`, `showVisualizer` (0 to 11), `showCustom`, `showLyrics` (the song title) |
| Screen off | `screenOff`, then any `show` method to turn it back on |
| Brightness | `setBrightness` (0 to 100), `getState` |
| Volume | `setVolume` (0 to 15), `getVolume` |
| Music | `getPlayStatus`, `setPlayStatus`, `previousTrack`, `nextTrack` |
| Clock | `setDateTime`, `getHour24`, `setHour24` |
| Temperature unit | `getTemperatureUnit`, `setTemperatureUnit` |
| Weather | `setWeather`, in Celsius with an icon from `Weather`, named like OpenWeatherMap's conditions |
| Alarms | `getAlarms`, `setAlarm`, with a sound by number |
| Sleep | `startSleep`, `stopSleep`: a light and a sound for some minutes, then the speaker turns off |
| Tools | `setStopwatch`, `setScoreboard`, `setCountdown`, `setNoiseMeter` |
| Games | `startGame` with an id from 1 to 15, named in `GAMES`, `exitGame`, `setGameKey`, `pressGameGo` |
| Keyboard light | `setKeyboardLight` with `Previous`, `Next` or `Toggle` |
| Remember volume | `getRememberVolume`, `setRememberVolume` |
| Notification sound | `getNotificationSound`, `setNotificationSound`: startup and Bluetooth sounds, 0 to 100 (0 is off) |
| Auto power off | `getAutoPowerOff`, `setAutoPowerOff`, in minutes, 0 is never |
| Startup channel | `getStartupChannel`, `setStartupChannel` with a `StartupChannel` |
| Channel timing | `getPeriodicTime`, `setPeriodicTime` (seconds the Custom screen shows its design before the time, 0 is off), `setPlayDuration` (seconds per design on Cloud, and for the time on Custom) |
| Firmware | `getFirmware` |
| Anything else | `setBoxMode`, `sendPacket` and `exchange`, with raw bytes |

## Notes
- Pictures and speaker text show until you switch screens. `saveSlot` keeps an animation in one of three Custom slots instead, also after the speaker turns off.
- A frame has at most 255 colours, as the speaker shows one with 256 as scattered pixels. A full 16x16 gradient loses one shade.
- `setPlayStatus` and the track methods work for Bluetooth audio. Not tried with an SD card.
- Writes are 20 bytes by default. Bigger ones are faster where the Bluetooth link takes them: set `chunkSize`, up to 512.
- Protocol details from [hass-divoom](https://github.com/d03n3rfr1tz3/hass-divoom) and [futpib's controller](https://github.com/futpib/divoom-ditoo-pro-controller).

## Playground
A page to try everything on the speaker: settings, test patterns, a paint grid, images and GIFs, text, tools and games, and raw commands. Needs Node.js 22.23.4 or newer. In a clone of this repository:
```bash
npm install
npm run dev
```

Then open http://localhost:8080/playground/ in Chrome or Edge. It rebuilds the library when you change `src/`.

## Develop
```bash
npm test        # build, check the test types and run the tests
npm run check   # check the types
```

## How it talks to the speaker
- Bluetooth LE service `49535343-fe7d-4ae5-8fa9-9fafd205e455`. Packets go to characteristic `...8841-43f4-a8d4-ecbe34729bb3` and replies come from `...1e4d-4bd9-ba61-23c647249616`.
- Each command is an opcode and payload in an envelope: `fe ef aa 55`, length, sequence, payload and checksum. The speaker confirms every envelope with opcode `33`, so writes don't wait for a Bluetooth response.
- Pictures are 16x16 frames: `aa`, length, time, palette, then a palette index per pixel. Opcode `8b` uploads them in 256-byte chunks.
