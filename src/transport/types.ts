export type DataHandler = (chunk: Uint8Array) => void;
export type DisconnectHandler = () => void;
export type Unsubscribe = () => void;

/** Carries framed packets to the speaker and replies back. */
export interface Transport {
  readonly connected: boolean;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  send(packet: Uint8Array): Promise<void>;
  onData(handler: DataHandler): Unsubscribe;
  /** Once per closed connection, whichever side closed it. */
  onDisconnect?(handler: DisconnectHandler): Unsubscribe;
}
