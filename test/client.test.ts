import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ACK_BYTE,
  Command,
  DitooClient,
  KeyboardLight,
  MockTransport,
  encodeKeyboardLightPacket,
  encodeResponse,
  encodeSetBrightnessPacket,
  encodeSetDateTimePacket,
  encodeSetVolumePacket,
  hexToBytes,
} from '../dist/index.js';
import type { DataHandler, DeviceResponse, Transport } from '../dist/index.js';

// Lets a test decide when each send finishes and which replies come back.
class ControlledTransport implements Transport {
  #connected = false;
  readonly #handlers = new Set<DataHandler>();
  readonly sent: Uint8Array[] = [];
  onSend: ((packet: Uint8Array) => Promise<void>) | undefined;

  get connected() {
    return this.#connected;
  }

  async connect() {
    this.#connected = true;
  }

  async disconnect() {
    this.#connected = false;
  }

  send(packet: Uint8Array): Promise<void> {
    this.sent.push(packet);
    return this.onSend ? this.onSend(packet) : Promise.resolve();
  }

  onData(handler: DataHandler) {
    this.#handlers.add(handler);
    return () => this.#handlers.delete(handler);
  }

  emit(bytes: Uint8Array) {
    for (const handler of this.#handlers) {
      handler(bytes);
    }
  }
}

const reply = (command: number, dataHex = '', ack = ACK_BYTE) => encodeResponse(command, ack, hexToBytes(dataHex));

describe('DitooClient', () => {
  it('reassembles split replies and picks extended replies by selector', async () => {
    const transport = new MockTransport();
    const client = new DitooClient(transport, { timeoutMs: 200 });
    const unsolicited: DeviceResponse[] = [];
    client.onResponse((response) => unsolicited.push(response));
    await client.connect();

    const firmware = client.getFirmware();
    const bytes = reply(Command.GetFirmware, '0157ab0400');
    transport.emitData(bytes.subarray(0, 5));
    transport.emitData(bytes.subarray(5));
    assert.deepEqual(await firmware, [306007]);

    const remember = client.getRememberVolume();
    const other = reply(Command.Extended, '2e01');
    const wanted = reply(Command.Extended, '1901');
    const joined = new Uint8Array(other.length + wanted.length);
    joined.set(other, 0);
    joined.set(wanted, other.length);
    transport.emitData(joined);
    assert.equal(await remember, true);
    assert.deepEqual(unsolicited[0]?.data, hexToBytes('2e01'));

    const state = client.getState();
    transport.emitData(reply(Command.GetState, '000000ff5000000001030000ff50000601000000286e'));
    assert.equal((await state).brightness, 0);

    client.dispose();
  });

  it('sends settings in the order they were made', async () => {
    const transport = new MockTransport();
    const client = new DitooClient(transport);
    await client.connect();

    await Promise.all([
      client.setBrightness(42),
      client.setVolume(8),
      client.setKeyboardLight(KeyboardLight.Toggle),
      client.setDateTime({ year: 2026, month: 12, day: 17, hour: 8, minute: 0, second: 0 }),
    ]);
    assert.deepEqual(transport.sent, [
      encodeSetBrightnessPacket(42),
      encodeSetVolumePacket(8),
      encodeKeyboardLightPacket(2),
      encodeSetDateTimePacket({ year: 2026, month: 12, day: 17, hour: 8, minute: 0, second: 0 }),
    ]);

    client.dispose();
  });

  it('starts a reply timeout only when its command gets its turn', async () => {
    const transport = new ControlledTransport();
    const client = new DitooClient(transport, { timeoutMs: 40 });
    await client.connect();

    let releaseFirst!: () => void;
    transport.onSend = (packet) => {
      if (packet[3] === Command.SetBrightness) {
        return new Promise<void>((resolve) => {
          releaseFirst = resolve;
        });
      }

      queueMicrotask(() => transport.emit(reply(Command.GetVolume, '07')));
      return Promise.resolve();
    };

    const first = client.setBrightness(50);
    const volume = client.getVolume();
    assert.equal(transport.sent.length, 1);

    await new Promise((resolve) => setTimeout(resolve, 60));
    releaseFirst();
    await first;
    assert.equal(await volume, 7);

    client.dispose();
  });

  it('rejects refused replies, timeouts and broken framing', async () => {
    const transport = new MockTransport();
    const errors: Error[] = [];
    const client = new DitooClient(transport, { timeoutMs: 25 });
    client.onError((error) => errors.push(error));

    await assert.rejects(() => client.getVolume(), /not connected/);
    await client.connect();
    await assert.rejects(() => client.getVolume(), /Timed out/);

    const rejected = client.getVolume();
    transport.emitData(reply(Command.GetVolume, '', 0x00));
    await assert.rejects(() => rejected, /rejected/);

    const corrupt = client.getVolume();
    transport.emitData(new Uint8Array([0xff, 0x05, 0x00]));
    await assert.rejects(() => corrupt, /Invalid response framing/);
    assert.equal(errors.length, 1);

    const recovered = client.getVolume();
    transport.emitData(reply(Command.GetVolume, '04'));
    assert.equal(await recovered, 4);

    client.dispose();
  });

  it('keeps going after a transport that throws instead of rejecting', async () => {
    const transport = new ControlledTransport();
    const client = new DitooClient(transport, { timeoutMs: 100 });
    await client.connect();

    let throwNext = true;
    transport.send = (packet: Uint8Array) => {
      if (throwNext) {
        throwNext = false;
        throw new Error('bad packet');
      }

      transport.sent.push(packet);
      queueMicrotask(() => transport.emit(reply(Command.GetVolume, '05')));
      return Promise.resolve();
    };

    await assert.rejects(() => client.setBrightness(10), /bad packet/);
    assert.equal(await client.getVolume(), 5);

    throwNext = true;
    await assert.rejects(() => client.getVolume(), /bad packet/);
    assert.equal(await client.getVolume(), 5);

    client.dispose();
  });

  it('cancels queued work and tells listeners when the link drops', async () => {
    const transport = new MockTransport();
    const client = new DitooClient(transport, { timeoutMs: 2000 });
    let drops = 0;
    client.onDisconnect(() => {
      drops += 1;
    });

    await client.connect();
    const pending = client.getVolume();
    const queued = client.getHour24();
    await transport.disconnect();
    await assert.rejects(() => pending, /disconnected/);
    await assert.rejects(() => queued, /disconnected/);
    assert.equal(drops, 1);

    await client.connect();
    await client.disconnect();
    assert.equal(drops, 2);

    client.dispose();
    await assert.rejects(() => client.connect(), /disposed/);
  });
});
