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
npm install ditoo-pro-controller
```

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

Commands run one at a time, in the order they were made. An upload counts as one command, so a status read waits until it's done. Uploads take `onProgress` and an `AbortSignal`. A command fails when the speaker refuses it, doesn't answer in time or the link drops.

For tests without a speaker, `MockTransport` records what the client sends and plays back replies.

## What it does
| | Methods |
| --- | --- |
| Pictures | `sendImage`, `sendFrames`, `sendText`, `sendAnimation` |
| Stills | `sendStill`, without the loading icon |
| Custom slots | `saveSlot`, `showSlot`, `clearSlot` |
| Display | `showClock` (style 0 to 18, colour), `showLight`, `showCloud`, `showVisualizer` (0 to 11), `showCustom` |
| Screen off | `screenOff`, then any `show` method to turn it back on |
| Brightness | `setBrightness` (0 to 100), `getState` |
| Volume | `setVolume` (0 to 15), `getVolume` |
| SD card | `setPlayStatus`, `previousTrack`, `nextTrack`, `getSdStatus` |
| Clock | `setDateTime`, `getHour24`, `setHour24`, `getClockFace`, `setClockFace` |
| Language | `setLanguage`, with a code from `LANGUAGES` |
| Temperature unit | `getTemperatureUnit`, `setTemperatureUnit` |
| Alarms | `getAlarms`, `setAlarm` |
| Tools | `setStopwatch`, `setScoreboard`, `setCountdown`, `setNoiseMeter` |
| Games | `startGame`, `exitGame`, `setGameKey`, `pressGameGo` |
| Keyboard light | `setKeyboardLight` with `Previous`, `Next` or `Toggle` |
| Auto power off | `getAutoPowerOff`, `setAutoPowerOff`, in minutes |
| App settings | `getRememberVolume`, `setRememberVolume`, `getAutoReconnect`, `setAutoReconnect` |
| Reset | `resetSettings` |
| Firmware | `getFirmware` |
| Anything else | `setBoxMode`, `sendPacket` and `exchange`, with raw bytes |

## Notes
- Pictures show until you switch screens. `saveSlot` keeps an animation in one of three Custom slots instead, also after the speaker turns off.
- A frame has at most 255 colours, as the speaker shows one with 256 as scattered pixels. A full 16x16 gradient loses one shade.
- Writes are 20 bytes by default. Bigger ones are faster where the Bluetooth link takes them: set `chunkSize`, up to 512.
- Connecting leaves the clock alone. Set `syncClockOnConnect` to sync it.
- After a page reload, `getKnownDitooDevices` finds the speaker again without the chooser. Chrome needs `chrome://flags/#enable-web-bluetooth-new-permissions-backend` for that.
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
