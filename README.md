# Ditoo Pro Controller
Controls a Divoom Ditoo Pro from the browser over Web Bluetooth, without the Divoom app: pictures, animations, text and the app's settings. It has no dependencies and works in Chrome and Edge on macOS, Windows and Android, on https or localhost.

## Use it
From GitHub, which builds it on install:
```bash
npm install github:gideontigelaar/ditoo-pro-controller
```

Or from a folder next to your project, after `npm run build` in that folder:
```bash
npm install ../ditoo-pro-controller
```

Connecting needs a click. In the browser's chooser, pick DitooPro-Light, the speaker's Bluetooth LE radio.
```ts
import { DitooClient, KeyboardLight, WebBluetoothTransport, requestDitooDevice } from 'ditoo-pro-controller';

const speaker = await requestDitooDevice();
// 180-byte writes without responses were about 25 times faster on a Mac. Leave the options out for the safe defaults.
const client = new DitooClient(new WebBluetoothTransport(speaker, { chunkSize: 180, writeWithoutResponse: true }));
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

Commands run one at a time in the order they were made, and an upload is one command, so status reads wait until it is done. Uploads take `onProgress` and an `AbortSignal`.

## What it does
| | Methods | Status |
| --- | --- | --- |
| Pictures | `sendImage`, `sendFrames`, `sendText`, `sendAnimation` | Tested |
| Stills | `sendStill` | Tested |
| Brightness | `setBrightness` (0 to 100), `getState` | Tested |
| Volume | `setVolume` (0 to 15), `getVolume` | Tested |
| Firmware | `getFirmware` | Tested |
| Clock | `setDateTime`, `getHour24`, `setHour24`, `getClockFace`, `setClockFace` | Tested |
| App settings | `getRememberVolume`, `setRememberVolume`, `getAutoReconnect`, `setAutoReconnect` | Tested |
| Auto power off | `getAutoPowerOff`, `setAutoPowerOff` in minutes | Tested |
| Alarms | `getAlarms`, `setAlarm` | Tested |
| Display | `showClock` (style 0 to 18, colour), `showLight`, `showCloud`, `showVisualizer` (0 to 11), `showCustom` | Tested |
| Screen off | `screenOff`, then any `show` method to turn it on | Tested |
| Custom slots | `saveSlot`, `showSlot`, `clearSlot` | Tested |
| Tools | `setStopwatch`, `setScoreboard`, `setCountdown`, `setNoiseMeter` | Tested |
| Games | `startGame`, `exitGame`, `setGameKey`, `pressGameGo` | Tested |
| Temperature unit | `getTemperatureUnit`, `setTemperatureUnit` | Tested |
| Keyboard light | `setKeyboardLight` with `Previous`, `Next` or `Toggle` | Tested |
| Anything else | `setBoxMode`, `sendPacket`, `exchange` | Raw bytes |

Tested on a Ditoo Pro with firmware 306006 or 306007. The rest follows [hass-divoom](https://github.com/d03n3rfr1tz3/hass-divoom) and [futpib's controller](https://github.com/futpib/divoom-ditoo-pro-controller); try it in the playground.

Uploads show until you switch screens. `saveSlot` keeps an animation on the speaker for the Custom screen instead, in one of three slots, through power off.

Pictures use at most 255 colours a frame, as the speaker shows a frame with 256 as scattered pixels. A full 16x16 gradient loses one shade for that.

## Playground
Pages to try everything on the speaker: settings, test patterns, a paint grid, images and GIFs, text, tools and games. Needs Node.js 22.23.4 or newer.
```bash
npm install
npm run dev
```

Then open http://localhost:8080/playground/ in Chrome or Edge. It rebuilds the library when you change `src/`. Copy the log to share what the speaker did.

## Develop
```bash
npm test        # build, check the test types and run the tests
npm run check   # check the types
```

## How it talks to the speaker
- Bluetooth LE service `49535343-fe7d-4ae5-8fa9-9fafd205e455`: packets go to characteristic `...8841-43f4-a8d4-ecbe34729bb3`, replies come from `...1e4d-4bd9-ba61-23c647249616`.
- Each command is an opcode and payload in an envelope, `fe ef aa 55`, length, sequence, payload and checksum, written 20 bytes at a time. The speaker confirms every envelope with a transport ACK, opcode `33`. With `chunkSize: 180` and `writeWithoutResponse: true`, a 255-colour still took 0.1 s instead of 3.2 s on a Mac.
- Pictures are 16x16 frames: `aa`, length, time, palette, then a palette index per pixel. Opcode `8b` uploads them in 256-byte chunks.
