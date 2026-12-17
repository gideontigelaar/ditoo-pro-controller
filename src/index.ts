export { BLE_HEADER, BLE_SEQUENCE_MAX, BLE_SEQUENCE_MIN, encodeBleEnvelope, nextBleSequence } from './protocol/ble.js';
export { bytesToHex, hexToBytes } from './protocol/hex.js';
export {
  ACK_BYTE,
  FRAME_END_BYTE,
  FRAME_START_BYTE,
  RESPONSE_COMMAND_BYTE,
  checksum16,
  decodeResponse,
  encodePacket,
  encodeResponse,
  parseResponseStream,
} from './protocol/packet.js';
export type { DeviceResponse, ParsedResponseStream } from './protocol/packet.js';
