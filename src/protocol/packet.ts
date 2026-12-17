// Frame: 01, length (LE16), opcode, payload, checksum (LE16), 02.
// Replies have opcode 04, then the opcode they answer, 55 if accepted, and the data.

export const FRAME_START_BYTE = 0x01;
export const FRAME_END_BYTE = 0x02;
export const RESPONSE_COMMAND_BYTE = 0x04;
export const ACK_BYTE = 0x55;

const MIN_RESPONSE_FRAME_LENGTH = 9;
const MAX_PACKET_PAYLOAD_LENGTH = 0xffff - 3;

export interface DeviceResponse {
  readonly originalCommand: number;
  readonly ack: boolean;
  readonly ackByte: number;
  readonly data: Uint8Array;
}

export interface ParsedResponseStream {
  readonly responses: DeviceResponse[];
  readonly remainder: Uint8Array;
}

export const assertUint8 = (value: number, label: string): void => {
  if (!Number.isInteger(value) || value < 0 || value > 0xff) {
    throw new RangeError(`${label} must be an integer between 0 and 255, got ${value}`);
  }
};

export const assertIntRange = (value: number, min: number, max: number, label: string): void => {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${label} must be an integer between ${min} and ${max}, got ${value}`);
  }
};

export const checksum16 = (bytes: Uint8Array): number => {
  let sum = 0;

  for (const byte of bytes) {
    sum = (sum + byte) & 0xffff;
  }

  return sum;
};

export const encodePacket = (command: number, payload: Uint8Array = new Uint8Array(0)): Uint8Array => {
  assertUint8(command, 'command');

  if (payload.length > MAX_PACKET_PAYLOAD_LENGTH) {
    throw new RangeError(`Payload length ${payload.length} exceeds maximum ${MAX_PACKET_PAYLOAD_LENGTH}`);
  }

  const frame = new Uint8Array(payload.length + 7);
  const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);

  frame[0] = FRAME_START_BYTE;
  view.setUint16(1, payload.length + 3, true);
  frame[3] = command;
  frame.set(payload, 4);
  view.setUint16(frame.length - 3, checksum16(frame.subarray(1, frame.length - 3)), true);
  frame[frame.length - 1] = FRAME_END_BYTE;

  return frame;
};

export const encodeResponse = (originalCommand: number, ackByte: number = ACK_BYTE, data: Uint8Array = new Uint8Array(0)): Uint8Array => {
  assertUint8(originalCommand, 'originalCommand');
  assertUint8(ackByte, 'ackByte');

  const payload = new Uint8Array(data.length + 2);
  payload[0] = originalCommand;
  payload[1] = ackByte;
  payload.set(data, 2);

  return encodePacket(RESPONSE_COMMAND_BYTE, payload);
};

const hexByte = (value: number) => `0x${value.toString(16).padStart(2, '0')}`;

export const decodeResponse = (bytes: Uint8Array): DeviceResponse => {
  if (bytes.length < MIN_RESPONSE_FRAME_LENGTH) {
    throw new Error(`Response too short: expected at least ${MIN_RESPONSE_FRAME_LENGTH} bytes, got ${bytes.length}`);
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const start = view.getUint8(0);

  if (start !== FRAME_START_BYTE) {
    throw new Error(`Invalid start byte: ${hexByte(start)}`);
  }

  const end = view.getUint8(bytes.length - 1);

  if (end !== FRAME_END_BYTE) {
    throw new Error(`Invalid end byte: ${hexByte(end)}`);
  }

  const fieldLength = view.getUint16(1, true);

  if (bytes.length !== fieldLength + 4) {
    throw new Error(`Length mismatch: field says ${fieldLength}, frame holds ${bytes.length - 4}`);
  }

  const commandByte = view.getUint8(3);

  if (commandByte !== RESPONSE_COMMAND_BYTE) {
    throw new Error(`Not a response packet: command byte ${hexByte(commandByte)}`);
  }

  const expected = checksum16(bytes.subarray(1, bytes.length - 3));
  const actual = view.getUint16(bytes.length - 3, true);

  if (actual !== expected) {
    throw new Error(`Checksum mismatch: expected ${expected}, got ${actual}`);
  }

  const ackByte = view.getUint8(5);
  return {
    originalCommand: view.getUint8(4),
    ack: ackByte === ACK_BYTE,
    ackByte,
    data: bytes.slice(6, bytes.length - 3),
  };
};

/** Replies can arrive split or joined, so a partial one is kept for the next call. */
export const parseResponseStream = (buffer: Uint8Array): ParsedResponseStream => {
  const responses: DeviceResponse[] = [];
  let offset = 0;

  while (buffer.length - offset >= 3) {
    const view = new DataView(buffer.buffer, buffer.byteOffset + offset, buffer.length - offset);
    const start = view.getUint8(0);
    const size = view.getUint16(1, true) + 4;

    if (start !== FRAME_START_BYTE || size < MIN_RESPONSE_FRAME_LENGTH) {
      throw new Error(`Invalid response framing at offset ${offset}: start=${hexByte(start)}, size=${size}`);
    }

    if (buffer.length - offset < size) {
      break;
    }

    responses.push(decodeResponse(buffer.subarray(offset, offset + size)));
    offset += size;
  }

  return { responses, remainder: buffer.slice(offset) };
};
