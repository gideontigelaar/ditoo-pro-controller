import { BLE_SEQUENCE_MIN, encodeBleEnvelope, nextBleSequence } from '../protocol/ble.js';
import { Command } from '../protocol/command.js';
import { FRAME_END_BYTE, FRAME_START_BYTE, checksum16, encodeResponse, parseResponseStream } from '../protocol/packet.js';
import type { DataHandler, DisconnectHandler, Transport, Unsubscribe } from './types.js';

/** The speaker shows up as DitooPro-Light. */
export const DITOO_BLE_SERVICE_UUID = '49535343-fe7d-4ae5-8fa9-9fafd205e455';
export const DITOO_BLE_WRITE_UUID = '49535343-8841-43f4-a8d4-ecbe34729bb3';
export const DITOO_BLE_NOTIFY_UUID = '49535343-1e4d-4bd9-ba61-23c647249616';
export const DITOO_BLE_TRANSPORT_ACK_OPCODE = Command.TransportAck;

/** 20 bytes works on every link. Bigger is faster where allowed, up to 512. */
export const DEFAULT_BLE_CHUNK_SIZE = 20;
export const MAX_BLE_CHUNK_SIZE = 512;
export const DEFAULT_BLE_CHUNK_DELAY_MS = 0;
export const DEFAULT_BLE_INIT_DELAY_MS = 1000;
export const DEFAULT_BLE_ACK_TIMEOUT_MS = 5000;
export const DEFAULT_BLE_PRIMER_SETTLE_MS = 150;

export interface BluetoothCharacteristicLike {
  readonly value?: DataView | null;
  writeValueWithResponse(value: Uint8Array<ArrayBuffer>): Promise<void>;
  writeValueWithoutResponse?(value: Uint8Array<ArrayBuffer>): Promise<void>;
  startNotifications(): Promise<BluetoothCharacteristicLike>;
  stopNotifications(): Promise<BluetoothCharacteristicLike>;
  addEventListener(type: string, listener: (event: Event) => void): void;
  removeEventListener(type: string, listener: (event: Event) => void): void;
}

export interface BluetoothServiceLike {
  getCharacteristic(uuid: string): Promise<BluetoothCharacteristicLike>;
}

export interface BluetoothGattServerLike {
  readonly connected: boolean;
  connect(): Promise<BluetoothGattServerLike>;
  disconnect(): void;
  getPrimaryService(uuid: string): Promise<BluetoothServiceLike>;
}

export interface BluetoothDeviceLike {
  readonly id?: string;
  readonly name?: string | undefined;
  readonly gatt?: BluetoothGattServerLike | undefined;
  addEventListener(type: string, listener: (event: Event) => void): void;
  removeEventListener(type: string, listener: (event: Event) => void): void;
}

export interface BluetoothRequestOptions {
  readonly filters?: readonly Record<string, unknown>[];
  readonly optionalServices?: readonly string[];
  readonly acceptAllDevices?: boolean;
}

export interface BluetoothLike {
  requestDevice(options: BluetoothRequestOptions): Promise<BluetoothDeviceLike>;
  getDevices?(): Promise<BluetoothDeviceLike[]>;
}

export interface RequestDitooDeviceOptions {
  /** Shows every device in the chooser. */
  readonly acceptAllDevices?: boolean;
  /** Ditoo by default. */
  readonly namePrefix?: string;
  /** navigator.bluetooth by default. */
  readonly bluetooth?: BluetoothLike;
}

export interface WebBluetoothTransportOptions {
  /** Bytes per write, 20 by default and up to 512. */
  readonly chunkSize?: number;
  /** A pause between writes, 0 by default. */
  readonly chunkDelayMs?: number;
  /** A pause after the clock sync on connect, 1000 by default. */
  readonly initDelayMs?: number;
  /** Wait for each ACK, 5000 by default. */
  readonly ackTimeoutMs?: number;
  /** Wait for the primer's reply, 150 by default. */
  readonly primerSettleMs?: number;
  /** Syncs the clock on connect. Off by default. */
  readonly syncClockOnConnect?: boolean;
  /** Sends a volume query on connect. On by default. */
  readonly primeSequence?: boolean;
  /** The time for the clock sync. */
  readonly now?: () => Date;
  /** On by default. Falls back to writes with a response. */
  readonly writeWithoutResponse?: boolean;
}

interface AckWaiter {
  readonly sequence: number;
  readonly timer: ReturnType<typeof setTimeout>;
  readonly resolve: () => void;
  readonly reject: (error: Error) => void;
}

interface PrimerWaiter {
  readonly sequence: number;
  readonly onAck: (ok: boolean) => void;
  readonly onReply: (opcode: number) => void;
  readonly onError: (error: Error) => void;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** The JSON clock sync sent on connect. */
export const buildSetUtcInitPayload = (now: Date = new Date()): Uint8Array => {
  const utc = Math.floor(now.getTime() / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const time = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  return new TextEncoder().encode(`{"Command":"Device\\/SetUTC","Utc":${utc},"Time":"${time}"}`);
};

const unwrapPacketPayload = (frame: Uint8Array): Uint8Array => {
  if (frame.length < 7) {
    throw new Error(`Packet frame too short: ${frame.length} bytes`);
  }

  const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);

  if (view.getUint8(0) !== FRAME_START_BYTE || view.getUint8(frame.length - 1) !== FRAME_END_BYTE) {
    throw new Error('Invalid packet start/end bytes for BLE transport');
  }

  if (view.getUint16(1, true) !== frame.length - 4) {
    throw new Error('Packet length mismatch for BLE transport');
  }

  const expected = checksum16(frame.subarray(1, frame.length - 3));
  const actual = view.getUint16(frame.length - 3, true);

  if (expected !== actual) {
    throw new Error('Packet checksum mismatch for BLE transport');
  }

  return frame.subarray(3, frame.length - 3);
};

const webBluetooth = (bluetooth?: BluetoothLike): BluetoothLike | undefined => {
  const nav = globalThis.navigator as { readonly bluetooth?: BluetoothLike } | undefined;
  return bluetooth ?? nav?.bluetooth;
};

/** The browser's chooser. Needs a click, on https or localhost. */
export const requestDitooDevice = async (options: RequestDitooDeviceOptions = {}): Promise<BluetoothDeviceLike> => {
  const bluetooth = webBluetooth(options.bluetooth);

  if (!bluetooth) {
    throw new Error('Web Bluetooth is not available in this browser');
  }

  if (options.acceptAllDevices) {
    return bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: [DITOO_BLE_SERVICE_UUID],
    });
  }

  const namePrefix = options.namePrefix ?? 'Ditoo';
  return bluetooth.requestDevice({
    filters: [{ services: [DITOO_BLE_SERVICE_UUID] }, { namePrefix }],
    optionalServices: [DITOO_BLE_SERVICE_UUID],
  });
};

/** Speakers allowed before. Needs chrome://flags/#enable-web-bluetooth-new-permissions-backend. */
export const getKnownDitooDevices = async (
  options: { readonly bluetooth?: BluetoothLike; readonly namePrefix?: string } = {},
): Promise<BluetoothDeviceLike[]> => {
  const bluetooth = webBluetooth(options.bluetooth);

  if (!bluetooth?.getDevices) {
    return [];
  }

  const namePrefix = options.namePrefix ?? 'Ditoo';
  const devices = await bluetooth.getDevices();
  return devices.filter((device) => device.name?.startsWith(namePrefix) ?? false);
};

/** Sends packets in BLE envelopes, one at a time. */
export class WebBluetoothTransport implements Transport {
  readonly #device: BluetoothDeviceLike;
  readonly #chunkSize: number;
  #writeWithoutResponse: boolean;
  readonly #chunkDelayMs: number;
  readonly #initDelayMs: number;
  readonly #ackTimeoutMs: number;
  readonly #primerSettleMs: number;
  readonly #syncClockOnConnect: boolean;
  readonly #primeSequence: boolean;
  readonly #now: () => Date;
  readonly #handlers = new Set<DataHandler>();
  readonly #disconnectHandlers = new Set<DisconnectHandler>();
  readonly #onDisconnected: () => void;
  readonly #onNotification: () => void;

  #writeChar: BluetoothCharacteristicLike | undefined;
  #notifyChar: BluetoothCharacteristicLike | undefined;
  #connected = false;
  #established = false;
  #sequence = BLE_SEQUENCE_MIN;
  #rxBuffer: Uint8Array = new Uint8Array(0);
  #suppressForward = false;
  #primerWaiter: PrimerWaiter | undefined;
  #ackWaiter: AckWaiter | undefined;
  #sendChain: Promise<void> = Promise.resolve();

  constructor(device: BluetoothDeviceLike, options: WebBluetoothTransportOptions = {}) {
    this.#device = device;
    this.#chunkSize = options.chunkSize ?? DEFAULT_BLE_CHUNK_SIZE;
    this.#writeWithoutResponse = options.writeWithoutResponse ?? true;
    this.#chunkDelayMs = options.chunkDelayMs ?? DEFAULT_BLE_CHUNK_DELAY_MS;
    this.#initDelayMs = options.initDelayMs ?? DEFAULT_BLE_INIT_DELAY_MS;
    this.#ackTimeoutMs = options.ackTimeoutMs ?? DEFAULT_BLE_ACK_TIMEOUT_MS;
    this.#primerSettleMs = options.primerSettleMs ?? DEFAULT_BLE_PRIMER_SETTLE_MS;
    this.#syncClockOnConnect = options.syncClockOnConnect ?? false;
    this.#primeSequence = options.primeSequence ?? true;
    this.#now = options.now ?? (() => new Date());

    if (!Number.isInteger(this.#chunkSize) || this.#chunkSize < 1 || this.#chunkSize > MAX_BLE_CHUNK_SIZE) {
      throw new RangeError(`chunkSize must be an integer between 1 and ${MAX_BLE_CHUNK_SIZE}, got ${this.#chunkSize}`);
    }

    this.#onDisconnected = () => {
      this.#cleanup(new Error('BLE transport disconnected'));
    };
    this.#onNotification = () => {
      this.#handleNotification();
    };
  }

  get connected(): boolean {
    return this.#connected;
  }

  async connect(): Promise<void> {
    if (this.#connected) {
      return;
    }

    const gatt = this.#device.gatt;

    if (!gatt) {
      throw new Error('Selected Bluetooth device does not expose a GATT server');
    }

    this.#rxBuffer = new Uint8Array(0);
    this.#sequence = BLE_SEQUENCE_MIN;

    try {
      const server = await gatt.connect();
      const service = await server.getPrimaryService(DITOO_BLE_SERVICE_UUID);
      const writeChar = await service.getCharacteristic(DITOO_BLE_WRITE_UUID);
      const notifyChar = await service.getCharacteristic(DITOO_BLE_NOTIFY_UUID);

      this.#writeChar = writeChar;
      this.#notifyChar = notifyChar;
      this.#device.addEventListener('gattserverdisconnected', this.#onDisconnected);
      notifyChar.addEventListener('characteristicvaluechanged', this.#onNotification);
      await notifyChar.startNotifications();
      this.#connected = true;

      if (this.#syncClockOnConnect) {
        await this.#writePayload(buildSetUtcInitPayload(this.#now()), 1);

        if (this.#initDelayMs > 0) {
          await sleep(this.#initDelayMs);
        }
      }

      if (this.#primeSequence) {
        await this.#sendPrimer();
      }

      this.#established = true;
    } catch (err: unknown) {
      this.#cleanup(err instanceof Error ? err : new Error(String(err)));

      if (gatt.connected) {
        gatt.disconnect();
      }

      throw err;
    }
  }

  async disconnect(): Promise<void> {
    const notifyChar = this.#notifyChar;
    const gatt = this.#device.gatt;
    this.#cleanup(new Error('BLE transport disconnected'));

    if (notifyChar) {
      try {
        await notifyChar.stopNotifications();
      } catch {
        // The speaker may have dropped the link already.
      }
    }

    if (gatt?.connected) {
      gatt.disconnect();
    }
  }

  /** One envelope at a time, each waiting for its ACK. */
  send(packet: Uint8Array): Promise<void> {
    const blePayload = unwrapPacketPayload(packet);
    const run = () => this.#sendPayload(blePayload);
    const next = this.#sendChain.then(run, run);
    this.#sendChain = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  onData(handler: DataHandler): Unsubscribe {
    this.#handlers.add(handler);
    return () => {
      this.#handlers.delete(handler);
    };
  }

  onDisconnect(handler: DisconnectHandler): Unsubscribe {
    this.#disconnectHandlers.add(handler);
    return () => {
      this.#disconnectHandlers.delete(handler);
    };
  }

  // The speaker ignores a repeated sequence, so send a volume query first.
  async #sendPrimer(): Promise<void> {
    if (!this.#connected) {
      throw new Error('Transport is not connected');
    }

    const sequence = this.#sequence;
    this.#sequence = nextBleSequence(sequence);
    this.#suppressForward = true;

    try {
      await new Promise<void>((resolve, reject) => {
        let acked = false;
        let replyReceived = false;
        let settled = false;
        let settleTimer: ReturnType<typeof setTimeout> | undefined;

        const finish = (err?: Error) => {
          if (settled) {
            return;
          }

          settled = true;
          clearTimeout(timeoutTimer);

          if (settleTimer !== undefined) {
            clearTimeout(settleTimer);
          }

          if (this.#primerWaiter === waiter) {
            this.#primerWaiter = undefined;
          }

          if (err) {
            reject(err);
          } else {
            resolve();
          }
        };

        const timeoutTimer = setTimeout(() => {
          finish(new Error(`Timed out after ${this.#ackTimeoutMs}ms waiting for BLE primer acknowledgment (seq 0x${sequence.toString(16)})`));
        }, this.#ackTimeoutMs);

        const waiter: PrimerWaiter = {
          sequence,
          onAck: (ok) => {
            if (!ok) {
              finish(new Error('BLE transport rejected primer command'));
              return;
            }

            acked = true;

            if (replyReceived || this.#primerSettleMs <= 0) {
              finish();
            } else {
              settleTimer = setTimeout(() => finish(), this.#primerSettleMs);
            }
          },
          onReply: (opcode) => {
            if (opcode === Command.GetVolume) {
              replyReceived = true;

              if (acked) {
                finish();
              }
            }
          },
          onError: (err) => finish(err),
        };

        this.#primerWaiter = waiter;
        this.#writePayload(new Uint8Array([Command.GetVolume]), sequence).catch((err: unknown) => {
          finish(err instanceof Error ? err : new Error(String(err)));
        });
      });
    } finally {
      this.#suppressForward = false;
      this.#primerWaiter = undefined;
    }
  }

  async #sendPayload(blePayload: Uint8Array): Promise<void> {
    if (!this.#connected) {
      throw new Error('Transport is not connected');
    }

    const sequence = this.#sequence;
    this.#sequence = nextBleSequence(sequence);

    await new Promise<void>((resolve, reject) => {
      const waiter: AckWaiter = {
        sequence,
        timer: setTimeout(() => {
          if (this.#ackWaiter === waiter) {
            this.#ackWaiter = undefined;
          }

          reject(new Error(`Timed out after ${this.#ackTimeoutMs}ms waiting for BLE acknowledgment (seq 0x${sequence.toString(16)})`));
        }, this.#ackTimeoutMs),
        resolve,
        reject,
      };

      this.#ackWaiter = waiter;
      this.#writePayload(blePayload, sequence).catch((err: unknown) => {
        if (this.#ackWaiter === waiter) {
          this.#ackWaiter = undefined;
          clearTimeout(waiter.timer);
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      });
    });
  }

  async #writePayload(payload: Uint8Array, sequence: number): Promise<void> {
    const writeChar = this.#writeChar;

    if (!writeChar || !this.#connected) {
      throw new Error('Transport is not connected');
    }

    const wire = encodeBleEnvelope(payload, sequence);

    for (let offset = 0; offset < wire.length; offset += this.#chunkSize) {
      await this.#write(writeChar, new Uint8Array(wire.subarray(offset, offset + this.#chunkSize)));

      if (this.#chunkDelayMs > 0 && offset + this.#chunkSize < wire.length) {
        await sleep(this.#chunkDelayMs);
      }
    }
  }

  // Without a response if possible, otherwise with one from then on.
  async #write(writeChar: BluetoothCharacteristicLike, chunk: Uint8Array<ArrayBuffer>): Promise<void> {
    if (this.#writeWithoutResponse && writeChar.writeValueWithoutResponse) {
      try {
        await writeChar.writeValueWithoutResponse(chunk);
        return;
      } catch (err: unknown) {
        if ((err as { name?: unknown } | null)?.name !== 'NotSupportedError') {
          throw err;
        }

        this.#writeWithoutResponse = false;
      }
    }

    await writeChar.writeValueWithResponse(chunk);
  }

  #handleNotification(): void {
    const view = this.#notifyChar?.value;

    if (!view) {
      return;
    }

    const incoming = new Uint8Array(view.byteLength);

    for (let i = 0; i < view.byteLength; i += 1) {
      incoming[i] = view.getUint8(i);
    }

    const merged = new Uint8Array(this.#rxBuffer.length + incoming.length);
    merged.set(this.#rxBuffer, 0);
    merged.set(incoming, this.#rxBuffer.length);

    let parsed;

    try {
      parsed = parseResponseStream(merged);
    } catch (err: unknown) {
      this.#rxBuffer = new Uint8Array(0);
      this.#rejectWaiter(err instanceof Error ? err : new Error(String(err)));
      return;
    }

    this.#rxBuffer = parsed.remainder;

    for (const response of parsed.responses) {
      if (response.originalCommand === DITOO_BLE_TRANSPORT_ACK_OPCODE) {
        const d = response.data;
        const activeSeq = this.#primerWaiter?.sequence ?? this.#ackWaiter?.sequence;

        if (activeSeq !== undefined && d.length === 4 && d[0] === (activeSeq & 0xff) && d[1] === 0 && d[2] === 0 && d[3] === 0) {
          if (this.#primerWaiter) {
            this.#primerWaiter.onAck(response.ack);
          } else if (this.#ackWaiter) {
            const waiter = this.#ackWaiter;
            this.#ackWaiter = undefined;
            clearTimeout(waiter.timer);

            if (response.ack) {
              waiter.resolve();
            } else {
              waiter.reject(new Error('BLE transport rejected command'));
            }
          }
        }

        continue;
      }

      if (this.#suppressForward) {
        this.#primerWaiter?.onReply(response.originalCommand);
        continue;
      }

      const frame = encodeResponse(response.originalCommand, response.ackByte, response.data);

      for (const handler of this.#handlers) {
        handler(new Uint8Array(frame));
      }
    }
  }

  #rejectWaiter(error: Error): void {
    const primer = this.#primerWaiter;

    if (primer) {
      this.#primerWaiter = undefined;
      primer.onError(error);
    }

    const waiter = this.#ackWaiter;

    if (waiter) {
      this.#ackWaiter = undefined;
      clearTimeout(waiter.timer);
      waiter.reject(error);
    }
  }

  #cleanup(error: Error): void {
    const wasEstablished = this.#established;
    this.#established = false;
    this.#connected = false;
    this.#suppressForward = false;
    this.#rxBuffer = new Uint8Array(0);
    this.#device.removeEventListener('gattserverdisconnected', this.#onDisconnected);

    if (this.#notifyChar) {
      this.#notifyChar.removeEventListener('characteristicvaluechanged', this.#onNotification);
    }

    this.#notifyChar = undefined;
    this.#writeChar = undefined;
    this.#rejectWaiter(error);

    if (wasEstablished) {
      for (const handler of this.#disconnectHandlers) {
        handler();
      }
    }
  }
}
