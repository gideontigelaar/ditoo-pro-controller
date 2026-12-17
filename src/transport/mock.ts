import type { DataHandler, DisconnectHandler, Transport, Unsubscribe } from './types.js';

/** Records what is sent and lets tests play replies back. */
export class MockTransport implements Transport {
  #connected = false;
  readonly #dataHandlers = new Set<DataHandler>();
  readonly #disconnectHandlers = new Set<DisconnectHandler>();
  /** Every packet sent, in order. */
  readonly sent: Uint8Array[] = [];

  get connected(): boolean {
    return this.#connected;
  }

  async connect(): Promise<void> {
    this.#connected = true;
  }

  async disconnect(): Promise<void> {
    if (!this.#connected) {
      return;
    }

    this.#connected = false;

    for (const handler of this.#disconnectHandlers) {
      handler();
    }
  }

  async send(packet: Uint8Array): Promise<void> {
    if (!this.#connected) {
      throw new Error('Transport is not connected');
    }

    this.sent.push(new Uint8Array(packet));
  }

  onData(handler: DataHandler): Unsubscribe {
    this.#dataHandlers.add(handler);
    return () => this.#dataHandlers.delete(handler);
  }

  onDisconnect(handler: DisconnectHandler): Unsubscribe {
    this.#disconnectHandlers.add(handler);
    return () => this.#disconnectHandlers.delete(handler);
  }

  /** Plays bytes back as if the speaker sent them. */
  emitData(chunk: Uint8Array): void {
    for (const handler of this.#dataHandlers) {
      handler(new Uint8Array(chunk));
    }
  }
}
