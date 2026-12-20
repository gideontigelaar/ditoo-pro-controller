import { decodeAlarmsReply, encodeGetAlarmsPacket, encodeSetAlarmPacket } from './protocol/alarm.js';
import type { AlarmConfig } from './protocol/alarm.js';
import type { RgbColor } from './format/frame.js';
import { encodeImage, encodeImageAnimation } from './format/image.js';
import type { ImageEncodeOptions, ImageFrame, PixelData } from './format/image.js';
import { renderText } from './format/text.js';
import type { TextOptions } from './format/text.js';
import { AnimationControlWord, MAX_ANIMATION_CHUNK_BYTES, encodeAnimationPacket, encodeAnimationPackets, encodeStillPacket } from './protocol/animation.js';
import {
  decodePeriodicTimeReply,
  decodeStartupChannelReply,
  encodeGetPeriodicTimePacket,
  encodeGetStartupChannelPacket,
  encodeSetPeriodicTimePacket,
  encodeSetPlayDurationPacket,
  encodeSetStartupChannelPacket,
} from './protocol/channels.js';
import { Command } from './protocol/command.js';
import {
  encodeGetAutoPowerOffPacket,
  encodeGetFirmwarePacket,
  encodeGetHour24Packet,
  encodeGetNotificationSoundPacket,
  encodeGetStatePacket,
  encodeGetPlayStatusPacket,
  encodeGetVolumePacket,
  encodeSetAutoPowerOffPacket,
  encodeSetBoxModePacket,
  encodeSetBrightnessPacket,
  encodeSetHour24Packet,
  encodeSetNotificationSoundPacket,
  encodeSetPlayStatusPacket,
  encodeSetVolumePacket,
  encodeSkipTrackPacket,
} from './protocol/controls.js';
import { encodeSetDateTimePacket } from './protocol/datetime.js';
import type { DeviceDateTime } from './protocol/datetime.js';
import {
  MAX_CLOCK_STYLE,
  encodeScreenOffPacket,
  encodeShowClockPacket,
  encodeShowCloudPacket,
  encodeShowCustomPacket,
  encodeShowLightPacket,
  encodeShowLyricsPacket,
  encodeShowVisualizerPacket,
} from './protocol/display.js';
import type { ClockExtras } from './protocol/display.js';
import { ExtendedCommand, encodeGetRememberVolumePacket, encodeSetRememberVolumePacket } from './protocol/extended.js';
import { encodeExitGamePacket, encodeGameGoPacket, encodeGameKeyPacket, encodeStartGamePacket } from './protocol/games.js';
import { encodeKeyboardLightPacket } from './protocol/keyboard.js';
import { encodeMarqueePackets } from './protocol/marquee.js';
import type { MarqueeOptions } from './protocol/marquee.js';
import { assertIntRange, parseResponseStream } from './protocol/packet.js';
import type { DeviceResponse } from './protocol/packet.js';
import {
  decodeAutoPowerOffReply,
  decodeExtendedFlagReply,
  decodeFirmwareReply,
  decodeFlagReply,
  decodeNotificationSoundReply,
  decodeStateReply,
  decodeVolumeReply,
} from './protocol/replies.js';
import type { DeviceState } from './protocol/replies.js';
import { encodeSleepPacket } from './protocol/sleep.js';
import type { SleepOptions } from './protocol/sleep.js';
import { encodeClearSlotPacket, encodeShowSlotPacket, encodeSlotPackets } from './protocol/slots.js';
import { encodeGetTemperatureUnitPacket, encodeSetTemperatureUnitPacket } from './protocol/temperature.js';
import type { TemperatureUnit } from './protocol/temperature.js';
import { encodeCountdownPacket, encodeNoiseMeterPacket, encodeScoreboardPacket, encodeStopwatchPacket } from './protocol/tools.js';
import { encodeSetWeatherPacket } from './protocol/weather.js';
import type { Transport, Unsubscribe } from './transport/types.js';

export const DEFAULT_RESPONSE_TIMEOUT_MS = 5000;
/** Gives the speaker time to store each chunk. */
export const DEFAULT_INTER_PACKET_DELAY_MS = 40;
const DEFAULT_SLOT_READY_TIMEOUT_MS = 3000;

export type ResponseHandler = (response: DeviceResponse) => void;
export type ErrorHandler = (error: Error) => void;
export type ClientDisconnectHandler = () => void;

export interface DitooClientOptions {
  /** How long to wait for a reply, 5000 by default. */
  readonly timeoutMs?: number;
  /** A pause between upload packets, 40 by default. */
  readonly interPacketDelayMs?: number;
}

export interface UploadProgress {
  readonly sentBytes: number;
  readonly totalBytes: number;
  readonly sentPackets: number;
  readonly totalPackets: number;
}

export interface UploadOptions {
  /** Overrides the client's pause between packets. */
  readonly interPacketDelayMs?: number;
  /** Stops the upload between packets. The speaker then shows the frames it already has. */
  readonly signal?: AbortSignal;
  /** After each packet. */
  readonly onProgress?: (progress: UploadProgress) => void;
}

export interface ExchangeOptions {
  /** Bytes the reply must start with, like an extended command's selector. */
  readonly prefix?: Uint8Array;
  /** Overrides the client's reply timeout. */
  readonly timeoutMs?: number;
}

export interface SaveSlotOptions extends UploadOptions {
  /** Wait for the speaker to be ready, 3000 by default. Goes on without an answer. */
  readonly readyTimeoutMs?: number;
}

export interface SendImageOptions extends UploadOptions, ImageEncodeOptions {}

export interface SendTextOptions extends UploadOptions, TextOptions {}

interface PendingReply {
  readonly opcode: number;
  readonly prefix: Uint8Array;
  readonly timer: ReturnType<typeof setTimeout>;
  readonly resolve: (response: DeviceResponse) => void;
  readonly reject: (error: Error) => void;
}

interface QueuedTask {
  readonly start: () => void;
  readonly cancel: (error: Error) => void;
}

const startsWith = (data: Uint8Array, prefix: Uint8Array): boolean => data.length >= prefix.length && prefix.every((byte, i) => data[i] === byte);

const concatBytes = (a: Uint8Array, b: Uint8Array): Uint8Array => {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
};

const asError = (err: unknown) => (err instanceof Error ? err : new Error(String(err)));

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// The speaker can report more than the 100 a show packet takes.
const showBrightness = (state: DeviceState) => Math.min(state.brightness, 100);

const abortReason = (signal: AbortSignal) => (signal.reason instanceof Error ? signal.reason : new Error('Upload aborted'));

/** Runs commands one at a time, in order. */
export class DitooClient {
  readonly #transport: Transport;
  readonly #timeoutMs: number;
  readonly #interPacketDelayMs: number;
  readonly #unsubscribeData: Unsubscribe;
  readonly #unsubscribeDisconnect: Unsubscribe | undefined;
  readonly #responseHandlers = new Set<ResponseHandler>();
  readonly #errorHandlers = new Set<ErrorHandler>();
  readonly #disconnectHandlers = new Set<ClientDisconnectHandler>();
  readonly #pending: PendingReply[] = [];
  readonly #queue: QueuedTask[] = [];
  #rxBuffer: Uint8Array = new Uint8Array(0);
  #busy = false;
  #draining = false;
  #disposed = false;

  constructor(transport: Transport, options: DitooClientOptions = {}) {
    this.#transport = transport;
    this.#timeoutMs = options.timeoutMs ?? DEFAULT_RESPONSE_TIMEOUT_MS;
    this.#interPacketDelayMs = options.interPacketDelayMs ?? DEFAULT_INTER_PACKET_DELAY_MS;
    this.#unsubscribeData = transport.onData((chunk) => this.#handleChunk(chunk));
    this.#unsubscribeDisconnect = transport.onDisconnect?.(() => this.#handleDisconnect());
  }

  get connected(): boolean {
    return this.#transport.connected;
  }

  async connect(): Promise<void> {
    if (this.#disposed) {
      throw new Error('Client disposed');
    }

    this.#rxBuffer = new Uint8Array(0);
    await this.#transport.connect();
  }

  async disconnect(): Promise<void> {
    this.#rxBuffer = new Uint8Array(0);
    this.#rejectAll(new Error('Transport disconnected'));
    const wasConnected = this.#transport.connected;
    await this.#transport.disconnect();

    // Transports without onDisconnect can't report it themselves.
    if (!this.#unsubscribeDisconnect && wasConnected) {
      this.#emitDisconnect();
    }
  }

  /** Stops listening and rejects anything still queued. */
  dispose(): void {
    this.#disposed = true;
    this.#unsubscribeData();
    this.#unsubscribeDisconnect?.();
    this.#rxBuffer = new Uint8Array(0);
    this.#rejectAll(new Error('Client disposed'));
    this.#responseHandlers.clear();
    this.#errorHandlers.clear();
    this.#disconnectHandlers.clear();
  }

  /** Replies nobody waited for, like status messages. */
  onResponse(handler: ResponseHandler): Unsubscribe {
    this.#responseHandlers.add(handler);
    return () => this.#responseHandlers.delete(handler);
  }

  /** Bytes from the speaker that don't parse as replies. */
  onError(handler: ErrorHandler): Unsubscribe {
    this.#errorHandlers.add(handler);
    return () => this.#errorHandlers.delete(handler);
  }

  /** Once per closed connection, whichever side closed it. */
  onDisconnect(handler: ClientDisconnectHandler): Unsubscribe {
    this.#disconnectHandlers.add(handler);
    return () => this.#disconnectHandlers.delete(handler);
  }

  /** A framed packet, like one from the encode functions. */
  sendPacket(packet: Uint8Array): Promise<void> {
    return this.#enqueue(() => this.#transport.send(packet));
  }

  /** Sends a packet and waits for the reply to the given opcode. */
  exchange(packet: Uint8Array, opcode: number, options: ExchangeOptions = {}): Promise<DeviceResponse> {
    return this.#enqueue(async () => (await this.#request(packet, opcode, options)) as DeviceResponse);
  }

  async getFirmware(): Promise<number[]> {
    return decodeFirmwareReply(await this.exchange(encodeGetFirmwarePacket(), Command.GetFirmware));
  }

  /** The display mode and brightness, with the raw bytes. */
  async getState(): Promise<DeviceState> {
    return decodeStateReply(await this.exchange(encodeGetStatePacket(), Command.GetState));
  }

  async getVolume(): Promise<number> {
    return decodeVolumeReply(await this.exchange(encodeGetVolumePacket(), Command.GetVolume));
  }

  /** 0 to 15. */
  async setVolume(volume: number): Promise<void> {
    await this.sendPacket(encodeSetVolumePacket(volume));
  }

  /** 0 to 100. */
  async setBrightness(brightness: number): Promise<void> {
    await this.sendPacket(encodeSetBrightnessPacket(brightness));
  }

  async getHour24(): Promise<boolean> {
    const reply = await this.exchange(encodeGetHour24Packet(), Command.Hour24);
    return decodeFlagReply(reply, Command.Hour24, 'getHour24');
  }

  async setHour24(enabled: boolean): Promise<void> {
    await this.sendPacket(encodeSetHour24Packet(enabled));
  }

  /** Now by default. */
  async setDateTime(dt: DeviceDateTime | Date = new Date()): Promise<void> {
    await this.sendPacket(encodeSetDateTimePacket(dt));
  }

  async getTemperatureUnit(): Promise<TemperatureUnit> {
    const reply = await this.exchange(encodeGetTemperatureUnitPacket(), Command.TemperatureUnit);
    return decodeFlagReply(reply, Command.TemperatureUnit, 'getTemperatureUnit') ? 'fahrenheit' : 'celsius';
  }

  async setTemperatureUnit(unit: TemperatureUnit): Promise<void> {
    await this.sendPacket(encodeSetTemperatureUnitPacket(unit));
  }

  /** In Celsius, with an icon from Weather. The clock shows it with its weather option on. */
  async setWeather(celsius: number, icon: number): Promise<void> {
    await this.sendPacket(encodeSetWeatherPacket(celsius, icon));
  }

  /** The speaker's own sounds, 0 to 100. */
  async getNotificationSound(): Promise<number> {
    return decodeNotificationSoundReply(await this.exchange(encodeGetNotificationSoundPacket(), Command.NotificationSound));
  }

  /** 0 turns it off. */
  async setNotificationSound(volume: number): Promise<void> {
    await this.sendPacket(encodeSetNotificationSoundPacket(volume));
  }

  /** "Remember power on volume" in the app. */
  async getRememberVolume(): Promise<boolean> {
    return this.#getExtendedFlag(encodeGetRememberVolumePacket(), ExtendedCommand.RememberVolume, 'getRememberVolume');
  }

  async setRememberVolume(enabled: boolean): Promise<void> {
    await this.sendPacket(encodeSetRememberVolumePacket(enabled));
  }

  /** A number from StartupChannel. */
  async getStartupChannel(): Promise<number> {
    return decodeStartupChannelReply(await this.exchange(encodeGetStartupChannelPacket(), Command.StartupChannel));
  }

  async setStartupChannel(channel: number): Promise<void> {
    await this.sendPacket(encodeSetStartupChannelPacket(channel));
  }

  /** Seconds the Custom screen shows its design before the time, 0 is off. */
  async getPeriodicTime(): Promise<number> {
    const prefix = new Uint8Array([ExtendedCommand.GetPeriodicTime]);
    return decodePeriodicTimeReply(await this.exchange(encodeGetPeriodicTimePacket(), Command.Extended, { prefix }));
  }

  async setPeriodicTime(seconds: number): Promise<void> {
    await this.sendPacket(encodeSetPeriodicTimePacket(seconds));
  }

  /** Seconds each design stays on Cloud, and the time on Custom. */
  async setPlayDuration(seconds: number): Promise<void> {
    await this.sendPacket(encodeSetPlayDurationPacket(seconds));
  }

  /** In minutes, 0 is never. */
  async getAutoPowerOff(): Promise<number> {
    return decodeAutoPowerOffReply(await this.exchange(encodeGetAutoPowerOffPacket(), Command.GetAutoPowerOff));
  }

  /** In minutes, so 6 hours is 360. 0 is never. */
  async setAutoPowerOff(minutes: number): Promise<void> {
    await this.sendPacket(encodeSetAutoPowerOffPacket(minutes));
  }

  async getAlarms(): Promise<AlarmConfig[]> {
    return decodeAlarmsReply(await this.exchange(encodeGetAlarmsPacket(), Command.GetAlarms));
  }

  /** Replaces the whole slot, so start from what getAlarms reports. */
  async setAlarm(alarm: AlarmConfig): Promise<void> {
    await this.sendPacket(encodeSetAlarmPacket(alarm));
  }

  /** A sleep light, then the speaker turns off. */
  async startSleep(options: SleepOptions): Promise<void> {
    await this.sendPacket(encodeSleepPacket(options));
  }

  /** Ends sleep early. */
  async stopSleep(): Promise<void> {
    await this.sendPacket(encodeSleepPacket({ minutes: 30 }, false));
  }

  /** True while music plays, also when it was started or paused on the phone. */
  async getPlayStatus(): Promise<boolean> {
    const reply = await this.exchange(encodeGetPlayStatusPacket(), Command.GetPlayStatus);
    return decodeFlagReply(reply, Command.GetPlayStatus, 'getPlayStatus');
  }

  /** Plays or pauses the music. */
  async setPlayStatus(playing: boolean): Promise<void> {
    await this.sendPacket(encodeSetPlayStatusPacket(playing));
  }

  async previousTrack(): Promise<void> {
    await this.sendPacket(encodeSkipTrackPacket(false));
  }

  async nextTrack(): Promise<void> {
    await this.sendPacket(encodeSkipTrackPacket(true));
  }

  /** KeyboardLight.Previous, Next or Toggle. */
  async setKeyboardLight(action: number): Promise<void> {
    await this.sendPacket(encodeKeyboardLightPacket(action));
  }

  /** Stopwatch.Start, Pause or Reset. */
  async setStopwatch(action: number): Promise<void> {
    await this.sendPacket(encodeStopwatchPacket(action));
  }

  /** Scores 0 to 999. Show another screen to close it. */
  async setScoreboard(red: number, blue: number): Promise<void> {
    await this.sendPacket(encodeScoreboardPacket(red, blue));
  }

  /** Up to 59:59. Off stops it. */
  async setCountdown(minutes: number, seconds: number, on = true): Promise<void> {
    await this.sendPacket(encodeCountdownPacket(minutes, seconds, on));
  }

  async setNoiseMeter(on: boolean): Promise<void> {
    await this.sendPacket(encodeNoiseMeterPacket(on));
  }

  /** A game's id is its index in GAMES plus 1. Go starts it. */
  async startGame(id: number): Promise<void> {
    await this.sendPacket(encodeStartGamePacket(id));
  }

  async exitGame(): Promise<void> {
    await this.sendPacket(encodeExitGamePacket());
  }

  /** Down, then up again. */
  async setGameKey(key: number, down: boolean): Promise<void> {
    await this.sendPacket(encodeGameKeyPacket(key, down));
  }

  async pressGameGo(): Promise<void> {
    await this.sendPacket(encodeGameGoPacket());
  }

  /** Style 0 to 18, white by default. Keeps the 12/24-hour setting. Extras you leave out are off. */
  async showClock(style = 0, color?: RgbColor, extras?: ClockExtras): Promise<void> {
    assertIntRange(style, 0, MAX_CLOCK_STYLE, 'style');
    const hour24 = await this.getHour24();
    await this.sendPacket(encodeShowClockPacket(hour24, style, color, extras));
  }

  /** Keeps the brightness unless you pass one. Effects other than Plain ignore the colour. */
  async showLight(color: RgbColor, brightness?: number, effect = 0): Promise<void> {
    await this.sendPacket(encodeShowLightPacket(color, brightness ?? showBrightness(await this.getState()), effect));
  }

  /** Any show method turns it back on. */
  async screenOff(): Promise<void> {
    await this.sendPacket(encodeScreenOffPacket(showBrightness(await this.getState())));
  }

  async showCloud(): Promise<void> {
    await this.sendPacket(encodeShowCloudPacket());
  }

  /** 0 to 11. Moves with sound once music plays. */
  async showVisualizer(index = 0): Promise<void> {
    await this.sendPacket(encodeShowVisualizerPacket(index));
  }

  /** The Custom screen, with what saveSlot keeps. */
  async showCustom(): Promise<void> {
    await this.sendPacket(encodeShowCustomPacket());
  }

  /** Text the speaker scrolls by itself, up to 255 characters. Show another screen to stop it. */
  async showMarquee(text: string, options?: MarqueeOptions): Promise<void> {
    const packets = encodeMarqueePackets(text, options);
    await this.#enqueue(async () => {
      for (const packet of packets) {
        await this.#transport.send(packet);
      }
    });
  }

  /** The title of the song that plays. */
  async showLyrics(): Promise<void> {
    await this.sendPacket(encodeShowLyricsPacket());
  }

  /** Raw opcode 45 bytes for other screens. */
  async setBoxMode(payload: Uint8Array): Promise<void> {
    await this.sendPacket(encodeSetBoxModePacket(payload));
  }

  /** Encoded frames, like encodeImageAnimation returns. */
  async sendAnimation(animation: Uint8Array, options: UploadOptions = {}): Promise<void> {
    const packets = encodeAnimationPackets(animation);

    if (options.signal?.aborted) {
      throw abortReason(options.signal);
    }

    return this.#enqueue(async () => {
      let started = false;

      try {
        await this.#sendPackets(packets, animation.length, options, async (packet) => {
          await this.#transport.send(packet);
          started = true;
        });
      } catch (err: unknown) {
        // Tell the speaker the rest isn't coming.
        if (started && this.#transport.connected) {
          try {
            await this.#transport.send(encodeAnimationPacket({ controlWord: AnimationControlWord.TerminateSending }));
          } catch {
            // The original error says more than this one.
          }
        }

        throw err;
      }
    });
  }

  /** Saves an animation for the Custom screen, slots 0 to 2. Survives power off. */
  async saveSlot(slot: number, animation: Uint8Array, options: SaveSlotOptions = {}): Promise<void> {
    const packets = encodeSlotPackets(slot, animation);

    if (options.signal?.aborted) {
      throw abortReason(options.signal);
    }

    const timeoutMs = options.readyTimeoutMs ?? DEFAULT_SLOT_READY_TIMEOUT_MS;

    // The speaker answers the first packet once it is ready for the rest.
    return this.#enqueue(() =>
      this.#sendPackets(packets, animation.length, options, async (packet) => {
        await this.#request(packet, Command.UserGif, { timeoutMs }, true);
      }),
    );
  }

  /** Shows a slot on the Custom screen. */
  async showSlot(slot: number): Promise<void> {
    const select = encodeShowSlotPacket(slot);
    await this.sendPacket(encodeShowCustomPacket());
    await this.sendPacket(select);
  }

  async clearSlot(slot: number): Promise<void> {
    await this.sendPacket(encodeClearSlotPacket(slot));
  }

  /** Like canvas getImageData(0, 0, 16, 16).data. */
  async sendImage(pixels: PixelData, options: SendImageOptions = {}): Promise<void> {
    await this.sendAnimation(encodeImage(pixels, options), options);
  }

  /** One picture, without the loading icon. */
  async sendStill(pixels: PixelData, options: ImageEncodeOptions = {}): Promise<void> {
    await this.sendPacket(encodeStillPacket(encodeImage(pixels, options)));
  }

  /** A frame can be { pixels, timeMs } for its own duration. */
  async sendFrames(frames: readonly (PixelData | ImageFrame)[], options: SendImageOptions = {}): Promise<void> {
    await this.sendAnimation(encodeImageAnimation(frames, options), options);
  }

  /** In the built-in pixel font; wider text scrolls. */
  async sendText(text: string, options: SendTextOptions = {}): Promise<void> {
    await this.sendFrames(renderText(text, options), options);
  }

  // Waits for a reply inside a running task. A missing optional reply gives undefined.
  #request(packet: Uint8Array, opcode: number, options: ExchangeOptions, optional = false): Promise<DeviceResponse | undefined> {
    const prefix = new Uint8Array(options.prefix ?? []);
    const timeoutMs = options.timeoutMs ?? this.#timeoutMs;

    return new Promise<DeviceResponse | undefined>((resolve, reject) => {
      const pending: PendingReply = {
        opcode,
        prefix,
        timer: setTimeout(() => {
          this.#removePending(pending);

          if (optional) {
            resolve(undefined);
          } else {
            reject(new Error(`Timed out after ${timeoutMs}ms waiting for a reply to 0x${opcode.toString(16)}`));
          }
        }, timeoutMs),
        resolve,
        reject,
      };
      this.#pending.push(pending);

      const fail = (err: unknown) => {
        if (this.#removePending(pending)) {
          clearTimeout(pending.timer);
          reject(asError(err));
        }
      };

      try {
        this.#transport.send(packet).catch(fail);
      } catch (err: unknown) {
        fail(err);
      }
    });
  }

  // Sends the packets with progress, pauses and abort.
  async #sendPackets(
    packets: readonly Uint8Array[],
    totalBytes: number,
    options: UploadOptions,
    sendFirst: (packet: Uint8Array) => Promise<void>,
  ): Promise<void> {
    const delayMs = options.interPacketDelayMs ?? this.#interPacketDelayMs;
    const { signal, onProgress } = options;

    for (const [i, packet] of packets.entries()) {
      if (signal?.aborted) {
        throw abortReason(signal);
      }

      await (i === 0 ? sendFirst(packet) : this.#transport.send(packet));
      onProgress?.({
        sentBytes: Math.min(i * MAX_ANIMATION_CHUNK_BYTES, totalBytes),
        totalBytes,
        sentPackets: i + 1,
        totalPackets: packets.length,
      });

      if (delayMs > 0 && i < packets.length - 1) {
        await sleep(delayMs);
      }
    }
  }

  async #getExtendedFlag(packet: Uint8Array, selector: number, label: string): Promise<boolean> {
    const reply = await this.exchange(packet, Command.Extended, { prefix: new Uint8Array([selector]) });
    return decodeExtendedFlagReply(reply, selector, label);
  }

  #enqueue<T>(run: () => Promise<T>): Promise<T> {
    if (this.#disposed) {
      return Promise.reject(new Error('Client disposed'));
    }

    if (!this.#transport.connected) {
      return Promise.reject(new Error('Transport is not connected'));
    }

    return new Promise<T>((resolve, reject) => {
      let cancelled = false;
      let released = false;

      const release = () => {
        if (released) {
          return;
        }

        released = true;
        this.#busy = false;
        this.#drain();
      };

      const task: QueuedTask = {
        start: () => {
          if (cancelled) {
            release();
            return;
          }

          if (this.#disposed || !this.#transport.connected) {
            release();
            reject(new Error(this.#disposed ? 'Client disposed' : 'Transport is not connected'));
            return;
          }

          let result: Promise<T>;

          try {
            result = run();
          } catch (err: unknown) {
            release();
            reject(asError(err));
            return;
          }

          result.then(
            (value) => {
              release();
              resolve(value);
            },
            (err: unknown) => {
              release();
              reject(asError(err));
            },
          );
        },
        cancel: (error: Error) => {
          if (cancelled) {
            return;
          }

          cancelled = true;
          reject(error);
        },
      };

      if (this.#busy) {
        this.#queue.push(task);
      } else {
        this.#busy = true;
        task.start();
      }
    });
  }

  #drain(): void {
    if (this.#draining) {
      return;
    }

    this.#draining = true;

    try {
      while (!this.#busy && this.#queue.length > 0) {
        const next = this.#queue.shift();

        if (!next) {
          continue;
        }

        this.#busy = true;
        next.start();
      }
    } finally {
      this.#draining = false;
    }
  }

  #handleDisconnect(): void {
    this.#rxBuffer = new Uint8Array(0);
    this.#rejectAll(new Error('Transport disconnected'));
    this.#emitDisconnect();
  }

  #emitDisconnect(): void {
    for (const handler of this.#disconnectHandlers) {
      handler();
    }
  }

  #handleChunk(chunk: Uint8Array): void {
    this.#rxBuffer = concatBytes(this.#rxBuffer, chunk);
    let parsed;

    try {
      parsed = parseResponseStream(this.#rxBuffer);
    } catch (err: unknown) {
      const error = asError(err);
      this.#rxBuffer = new Uint8Array(0);
      this.#rejectPending(error);

      for (const handler of this.#errorHandlers) {
        handler(error);
      }

      return;
    }

    this.#rxBuffer = parsed.remainder;

    for (const response of parsed.responses) {
      const index = this.#pending.findIndex((pending) => pending.opcode === response.originalCommand && startsWith(response.data, pending.prefix));
      const pending = index === -1 ? undefined : this.#pending.splice(index, 1)[0];

      if (pending) {
        clearTimeout(pending.timer);
        pending.resolve(response);
        continue;
      }

      for (const handler of this.#responseHandlers) {
        handler(response);
      }
    }
  }

  #removePending(target: PendingReply): boolean {
    const index = this.#pending.indexOf(target);

    if (index === -1) {
      return false;
    }

    this.#pending.splice(index, 1);
    return true;
  }

  #rejectAll(error: Error): void {
    while (this.#queue.length > 0) {
      this.#queue.shift()?.cancel(error);
    }

    this.#rejectPending(error);
  }

  #rejectPending(error: Error): void {
    while (this.#pending.length > 0) {
      const pending = this.#pending.shift();

      if (!pending) {
        continue;
      }

      clearTimeout(pending.timer);
      pending.reject(error);
    }
  }
}
