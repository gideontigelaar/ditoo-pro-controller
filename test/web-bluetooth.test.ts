import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ACK_BYTE,
  BLE_SEQUENCE_MIN,
  Command,
  DEFAULT_BLE_CHUNK_DELAY_MS,
  DITOO_BLE_NOTIFY_UUID,
  DITOO_BLE_SERVICE_UUID,
  DITOO_BLE_TRANSPORT_ACK_OPCODE,
  DITOO_BLE_WRITE_UUID,
  DitooClient,
  MAX_BLE_CHUNK_SIZE,
  WebBluetoothTransport,
  buildSetUtcInitPayload,
  bytesToHex,
  encodeBleEnvelope,
  encodeAnimationPackets,
  encodeGetVolumePacket,
  encodeResponse,
  getKnownDitooDevices,
  hexToBytes,
  requestDitooDevice,
} from '../dist/index.js';
import type { BluetoothCharacteristicLike, BluetoothDeviceLike, BluetoothRequestOptions } from '../dist/index.js';

class FakeEventTarget {
  readonly #listeners = new Map<string, Set<(event: Event) => void>>();

  addEventListener(type: string, listener: (event: Event) => void): void {
    let set = this.#listeners.get(type);

    if (!set) {
      set = new Set();
      this.#listeners.set(type, set);
    }

    set.add(listener);
  }

  removeEventListener(type: string, listener: (event: Event) => void): void {
    this.#listeners.get(type)?.delete(listener);
  }

  emit(type: string): void {
    const event = new Event(type);

    for (const listener of this.#listeners.get(type) ?? []) {
      listener(event);
    }
  }
}

const createFakeBleDevice = (onWrite: (chunk: Uint8Array, writeChar: FakeCharacteristic, notifyChar: FakeCharacteristic) => void) => {
  const deviceEvents = new FakeEventTarget();
  const notifyEvents = new FakeEventTarget();
  const writes: Uint8Array[] = [];
  const unanswered: number[] = [];

  const notifyChar: FakeCharacteristic = {
    value: null,
    async writeValueWithResponse() {
      throw new Error('Notify characteristic is read-only');
    },
    async startNotifications() {
      return notifyChar;
    },
    async stopNotifications() {
      return notifyChar;
    },
    addEventListener: (t, l) => notifyEvents.addEventListener(t, l),
    removeEventListener: (t, l) => notifyEvents.removeEventListener(t, l),
    emitBytes(bytes: Uint8Array) {
      const copy = new Uint8Array(bytes);
      notifyChar.value = new DataView(copy.buffer, copy.byteOffset, copy.byteLength);
      notifyEvents.emit('characteristicvaluechanged');
    },
  };

  const writeChar: FakeCharacteristic = {
    value: null,
    async writeValueWithResponse(chunk: Uint8Array<ArrayBuffer>) {
      const copy = new Uint8Array(chunk);
      writes.push(copy);
      onWrite(copy, writeChar, notifyChar);
    },
    async writeValueWithoutResponse(chunk: Uint8Array<ArrayBuffer>) {
      unanswered.push(chunk.length);
      await writeChar.writeValueWithResponse(chunk);
    },
    async startNotifications() {
      return writeChar;
    },
    async stopNotifications() {
      return writeChar;
    },
    addEventListener() {},
    removeEventListener() {},
    emitBytes() {},
  };

  let gattConnected = false;
  const gatt = {
    get connected() {
      return gattConnected;
    },
    async connect() {
      gattConnected = true;
      return gatt;
    },
    disconnect() {
      if (!gattConnected) {
        return;
      }

      gattConnected = false;
      deviceEvents.emit('gattserverdisconnected');
    },
    async getPrimaryService(uuid: string) {
      assert.equal(uuid, DITOO_BLE_SERVICE_UUID);
      return {
        async getCharacteristic(charUuid: string) {
          if (charUuid === DITOO_BLE_WRITE_UUID) {
            return writeChar;
          }

          if (charUuid === DITOO_BLE_NOTIFY_UUID) {
            return notifyChar;
          }

          throw new Error(`Unexpected characteristic: ${charUuid}`);
        },
      };
    },
  };

  const device: BluetoothDeviceLike = {
    name: 'DitooPro-Test',
    gatt,
    addEventListener: (t, l) => deviceEvents.addEventListener(t, l),
    removeEventListener: (t, l) => deviceEvents.removeEventListener(t, l),
  };

  return { device, writeChar, notifyChar, writes, unanswered, disconnect: () => gatt.disconnect() };
};

interface FakeCharacteristic extends BluetoothCharacteristicLike {
  value: DataView | null;
  emitBytes(bytes: Uint8Array): void;
}

// The speaker's transport ACK for the envelope with this sequence. A written envelope has the sequence's low byte at 7.
const ack = (sequence: number, ok = true) => encodeResponse(DITOO_BLE_TRANSPORT_ACK_OPCODE, ok ? ACK_BYTE : 0x00, new Uint8Array([sequence & 0xff, 0, 0, 0]));

describe('WebBluetoothTransport', () => {
  it('builds the JSON clock sync', () => {
    const dt = new Date(2026, 11, 17, 13, 20, 5);
    const utc = Math.floor(dt.getTime() / 1000);
    const text = new TextDecoder().decode(buildSetUtcInitPayload(dt));
    assert.equal(text, `{"Command":"Device\\/SetUTC","Utc":${utc},"Time":"2026-12-17 13:20:05"}`);
  });

  it("asks the chooser for the speaker's service and name", async () => {
    let seen: BluetoothRequestOptions | undefined;
    const { device } = createFakeBleDevice(() => {});
    const picked = await requestDitooDevice({
      bluetooth: {
        async requestDevice(options) {
          seen = options;
          return device;
        },
      },
    });
    assert.equal(picked, device);
    assert.deepEqual(seen, {
      filters: [{ services: [DITOO_BLE_SERVICE_UUID] }, { namePrefix: 'Ditoo' }],
      optionalServices: [DITOO_BLE_SERVICE_UUID],
    });
  });

  it('syncs the clock on connect, reassembles split replies and rejects NAKs', async () => {
    const now = new Date(2026, 11, 17, 13, 20, 5);
    const initWire = encodeBleEnvelope(buildSetUtcInitPayload(now), 1);
    const initChunks = Math.ceil(initWire.length / 20);
    const init: Uint8Array[] = [];
    let stage: 'primer' | 'firmware' | 'brightness' = 'primer';

    const fake = createFakeBleDevice((chunk, _w, notify) => {
      assert.ok(chunk.length <= 20);

      if (init.length < initChunks) {
        init.push(chunk);
        return;
      }

      if (stage === 'primer') {
        assert.equal(bytesToHex(chunk), bytesToHex(encodeBleEnvelope(new Uint8Array([Command.GetVolume]), BLE_SEQUENCE_MIN)));
        stage = 'firmware';
        notify.emitBytes(encodeResponse(Command.GetVolume, ACK_BYTE, new Uint8Array([9])));
        notify.emitBytes(ack(BLE_SEQUENCE_MIN));
        return;
      }

      if (stage === 'firmware') {
        assert.equal(bytesToHex(chunk), bytesToHex(encodeBleEnvelope(new Uint8Array([Command.GetFirmware, 0x00]), BLE_SEQUENCE_MIN + 1)));
        stage = 'brightness';
        // The reply comes in two notifications, before the envelope's ACK.
        const reply = hexToBytes('010a000437550157ab0400a10102');
        notify.emitBytes(reply.subarray(0, 6));
        notify.emitBytes(reply.subarray(6));
        notify.emitBytes(ack(BLE_SEQUENCE_MIN + 1));
        return;
      }

      notify.emitBytes(ack(BLE_SEQUENCE_MIN + 2, false));
    });

    const transport = new WebBluetoothTransport(fake.device, {
      syncClockOnConnect: true,
      initDelayMs: 0,
      ackTimeoutMs: 200,
      now: () => now,
    });
    const client = new DitooClient(transport, { timeoutMs: 200, interPacketDelayMs: 0 });
    const unsolicited: number[] = [];
    client.onResponse((reply) => unsolicited.push(reply.originalCommand));

    await client.connect();
    assert.equal(init.map(bytesToHex).join(''), bytesToHex(initWire));
    assert.deepEqual(unsolicited, []);

    assert.deepEqual(await client.getFirmware(), [306007]);
    await assert.rejects(() => client.setBrightness(10), /rejected/);

    fake.disconnect();
    assert.equal(client.connected, false);
    client.dispose();
  });

  it('leaves the clock alone, writes without pauses and ignores a late primer reply', async () => {
    let firstWrite = true;
    const fake = createFakeBleDevice((chunk, _w, notify) => {
      if (firstWrite) {
        firstWrite = false;
        assert.equal(bytesToHex(chunk), bytesToHex(encodeBleEnvelope(new Uint8Array([Command.GetVolume]), BLE_SEQUENCE_MIN)));
        notify.emitBytes(ack(BLE_SEQUENCE_MIN));
        setTimeout(() => {
          notify.emitBytes(encodeResponse(Command.GetVolume, ACK_BYTE, new Uint8Array([15])));
        }, 10);
        return;
      }

      notify.emitBytes(encodeResponse(Command.GetVolume, ACK_BYTE, new Uint8Array([4])));
      notify.emitBytes(ack(BLE_SEQUENCE_MIN + 1));
    });

    const t = new WebBluetoothTransport(fake.device, {
      ackTimeoutMs: 300,
      primerSettleMs: 80,
    });
    const c = new DitooClient(t, { timeoutMs: 300 });
    const unsolicited: number[] = [];
    c.onResponse((r) => unsolicited.push(r.originalCommand));

    assert.equal(DEFAULT_BLE_CHUNK_DELAY_MS, 0);
    await c.connect();
    assert.deepEqual(unsolicited, []);
    assert.equal(await c.getVolume(), 4);
    assert.deepEqual(unsolicited, []);
    c.dispose();
  });

  it('finishes the primer when the speaker ignores a repeated sequence', async () => {
    const fake = createFakeBleDevice((_chunk, _w, notify) => {
      notify.emitBytes(ack(BLE_SEQUENCE_MIN));
    });
    const t = new WebBluetoothTransport(fake.device, {
      ackTimeoutMs: 500,
      primerSettleMs: 25,
    });
    const start = Date.now();
    await t.connect();
    assert.ok(Date.now() - start < 250);
    await t.disconnect();
  });

  it('reports a dropped link once, rejects what was waiting and reconnects', async () => {
    const fake = createFakeBleDevice((chunk, _w, notify) => {
      notify.emitBytes(ack(chunk[7] ?? 0));
    });
    const t = new WebBluetoothTransport(fake.device, { ackTimeoutMs: 300, primerSettleMs: 0 });
    const c = new DitooClient(t, { timeoutMs: 2000 });
    let drops = 0;
    c.onDisconnect(() => {
      drops += 1;
    });

    await c.connect();
    const pending = c.getVolume();
    await new Promise((resolve) => setTimeout(resolve, 20));
    fake.disconnect();
    await assert.rejects(() => pending, /disconnected/);
    assert.equal(drops, 1);
    assert.equal(t.connected, false);

    await c.connect();
    assert.equal(t.connected, true);
    await c.disconnect();
    assert.equal(drops, 2);
    c.dispose();
  });

  it('lists known speakers only where the browser can', async () => {
    const ditoo = createFakeBleDevice(() => {}).device;
    const other = { ...createFakeBleDevice(() => {}).device, name: 'Headphones' };
    const bluetooth = { requestDevice: async () => ditoo, getDevices: async () => [ditoo, other] };
    assert.deepEqual(
      (await getKnownDitooDevices({ bluetooth })).map((device) => device.name),
      ['DitooPro-Test'],
    );
    assert.deepEqual(await getKnownDitooDevices({ bluetooth: { requestDevice: async () => ditoo } }), []);
  });

  it('writes larger chunks when asked and rejects sizes over 512', async () => {
    const fake = createFakeBleDevice((chunk, _w, notify) => {
      if (chunk[0] === 0xfe) {
        notify.emitBytes(ack(chunk[7] ?? 0));
      }
    });
    const transport = new WebBluetoothTransport(fake.device, { chunkSize: 180, primerSettleMs: 0 });
    await transport.connect();
    const writesBefore = fake.writes.length;

    const [, chunk] = encodeAnimationPackets(new Uint8Array(256));
    await transport.send(chunk!);
    // 1 opcode + 263 payload bytes + 13 envelope bytes = 277, so two writes of up to 180.
    assert.deepEqual(
      fake.writes.slice(writesBefore).map((write) => write.length),
      [180, 97],
    );
    assert.deepEqual(fake.unanswered.slice(-2), [180, 97]);
    await transport.disconnect();

    const unansweredBefore = fake.unanswered.length;
    const answered = new WebBluetoothTransport(fake.device, {
      chunkSize: 180,
      primerSettleMs: 0,
      writeWithoutResponse: false,
    });
    await answered.connect();
    await answered.send(chunk!);
    assert.equal(fake.unanswered.length, unansweredBefore);
    await answered.disconnect();

    assert.equal(MAX_BLE_CHUNK_SIZE, 512);
    assert.throws(() => new WebBluetoothTransport(fake.device, { chunkSize: 513 }), RangeError);
    assert.throws(() => new WebBluetoothTransport(fake.device, { chunkSize: 0 }), RangeError);
  });

  it('falls back to writes with a response where writes without one are not supported', async () => {
    const fake = createFakeBleDevice((chunk, _w, notify) => {
      notify.emitBytes(ack(chunk[7] ?? 0));
    });
    let refused = 0;
    fake.writeChar.writeValueWithoutResponse = async () => {
      refused += 1;
      throw new DOMException('Not supported', 'NotSupportedError');
    };
    const transport = new WebBluetoothTransport(fake.device, { primerSettleMs: 0 });
    await transport.connect();
    await transport.send(encodeGetVolumePacket());
    assert.equal(refused, 1);
    assert.equal(fake.writes.length, 2);
    await transport.disconnect();

    fake.writeChar.writeValueWithoutResponse = async () => {
      throw new DOMException('GATT operation failed', 'NetworkError');
    };
    const failing = new WebBluetoothTransport(fake.device, { primerSettleMs: 0 });
    await assert.rejects(() => failing.connect(), /GATT operation failed/);
  });
});
