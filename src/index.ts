export { DEFAULT_INTER_PACKET_DELAY_MS, DEFAULT_RESPONSE_TIMEOUT_MS, DitooClient } from './client.js';
export type {
  ClientDisconnectHandler,
  DitooClientOptions,
  ErrorHandler,
  ExchangeOptions,
  ResponseHandler,
  SaveSlotOptions,
  SendImageOptions,
  SendTextOptions,
  UploadOptions,
  UploadProgress,
} from './client.js';
export {
  ALARM_SLOT_BYTES,
  ALARM_SLOT_COUNT,
  AlarmDay,
  decodeAlarmSlot,
  decodeAlarmsReply,
  encodeAlarmPayload,
  encodeGetAlarmsPacket,
  encodeSetAlarmPacket,
} from './protocol/alarm.js';
export type { AlarmConfig } from './protocol/alarm.js';
export {
  AnimationControlWord,
  MAX_ANIMATION_CHUNK_BYTES,
  encodeAnimationPacket,
  encodeAnimationPackets,
  encodeAnimationPayload,
  encodeStillPacket,
} from './protocol/animation.js';
export type { AnimationCommand, AnimationControlWordValue } from './protocol/animation.js';
export { BLE_HEADER, BLE_SEQUENCE_MAX, BLE_SEQUENCE_MIN, encodeBleEnvelope, nextBleSequence } from './protocol/ble.js';
export {
  StartupChannel,
  decodePeriodicTimeReply,
  decodeStartupChannelReply,
  encodeGetPeriodicTimePacket,
  encodeGetStartupChannelPacket,
  encodeSetPeriodicTimePacket,
  encodeSetPlayDurationPacket,
  encodeSetStartupChannelPacket,
} from './protocol/channels.js';
export { Command } from './protocol/command.js';
export type { CommandCode } from './protocol/command.js';
export {
  MAX_BRIGHTNESS,
  MAX_VOLUME,
  encodeGetAutoPowerOffPacket,
  encodeGetFirmwarePacket,
  encodeGetHour24Packet,
  encodeGetNotificationSoundPacket,
  encodeGetStatePacket,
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
export {
  FRAME_HEADER_MAGIC,
  FRAME_HEADER_SIZE,
  MATRIX_HEIGHT,
  MATRIX_WIDTH,
  MAX_FRAME_COLORS,
  PIXEL_COUNT,
  bitsPerPixel,
  createFrameFromRgb,
  decodeAnimation,
  decodeFrame,
  decodeFrameHeader,
  decodePixelData,
  encodeAnimation,
  encodeFrame,
  encodeFrameHeader,
  encodePixelData,
} from './format/frame.js';
export type { DecodedFrame, Frame, FrameHeader, FrameInput, RgbColor } from './format/frame.js';
export { DEFAULT_ANIMATION_FRAME_MS, DEFAULT_IMAGE_FRAME_MS, encodeImage, encodeImageAnimation, rgbaToRgb, toRgb } from './format/image.js';
export type { ImageEncodeOptions, ImageFrame, PixelData } from './format/image.js';
export { GLYPH_HEIGHT, glyphColumns } from './format/font.js';
export { DEFAULT_MAX_TEXT_FRAMES, DEFAULT_TEXT_FRAME_MS, measureText, renderText } from './format/text.js';
export type { TextOptions } from './format/text.js';
export {
  DisplayMode,
  LightEffect,
  MAX_CLOCK_STYLE,
  MAX_LIGHT_EFFECT,
  MAX_NOTIFICATION,
  MAX_VISUALIZER,
  encodeNotificationPacket,
  encodeScreenOffPacket,
  encodeShowClockPacket,
  encodeShowCloudPacket,
  encodeShowCustomPacket,
  encodeShowLightPacket,
  encodeShowLyricsPacket,
  encodeShowVisualizerPacket,
} from './protocol/display.js';
export type { ClockExtras, DisplayModeValue } from './protocol/display.js';
export { deviceDateTime, encodeDateTimePayload, encodeSetDateTimePacket } from './protocol/datetime.js';
export type { DeviceDateTime } from './protocol/datetime.js';
export { ExtendedCommand, encodeExtendedPacket, encodeGetRememberVolumePacket, encodeSetRememberVolumePacket } from './protocol/extended.js';
export { GAMES, GameKey, encodeExitGamePacket, encodeGameGoPacket, encodeGameKeyPacket, encodeStartGamePacket } from './protocol/games.js';
export type { GameKeyValue } from './protocol/games.js';
export { bytesToHex, hexToBytes } from './protocol/hex.js';
export { KeyboardLight, encodeKeyboardLightPacket } from './protocol/keyboard.js';
export type { KeyboardLightAction } from './protocol/keyboard.js';
export { MAX_MARQUEE_LENGTH, encodeMarqueePackets } from './protocol/marquee.js';
export type { MarqueeOptions } from './protocol/marquee.js';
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
export {
  assertReply,
  decodeAutoPowerOffReply,
  decodeExtendedFlagReply,
  decodeFirmwareReply,
  decodeFlagReply,
  decodeNotificationSoundReply,
  decodeStateReply,
  decodeVolumeReply,
} from './protocol/replies.js';
export type { DeviceState } from './protocol/replies.js';
export { encodeSleepPacket } from './protocol/sleep.js';
export type { SleepOptions } from './protocol/sleep.js';
export { SLOT_COUNT, encodeClearSlotPacket, encodeShowSlotPacket, encodeSlotPackets } from './protocol/slots.js';
export { encodeGetTemperatureUnitPacket, encodeSetTemperatureUnitPacket } from './protocol/temperature.js';
export type { TemperatureUnit } from './protocol/temperature.js';
export { MAX_SCORE, Stopwatch, encodeCountdownPacket, encodeNoiseMeterPacket, encodeScoreboardPacket, encodeStopwatchPacket } from './protocol/tools.js';
export type { StopwatchAction } from './protocol/tools.js';
export { Weather, encodeSetWeatherPacket } from './protocol/weather.js';
export { MockTransport } from './transport/mock.js';
export type { DataHandler, DisconnectHandler, Transport, Unsubscribe } from './transport/types.js';
export {
  DEFAULT_BLE_ACK_TIMEOUT_MS,
  DEFAULT_BLE_CHUNK_DELAY_MS,
  DEFAULT_BLE_CHUNK_SIZE,
  DEFAULT_BLE_PRIMER_SETTLE_MS,
  DITOO_BLE_NOTIFY_UUID,
  DITOO_BLE_SERVICE_UUID,
  DITOO_BLE_TRANSPORT_ACK_OPCODE,
  DITOO_BLE_WRITE_UUID,
  MAX_BLE_CHUNK_SIZE,
  WebBluetoothTransport,
  requestDitooDevice,
} from './transport/web-bluetooth.js';
export type {
  BluetoothCharacteristicLike,
  BluetoothDeviceLike,
  BluetoothGattServerLike,
  BluetoothLike,
  BluetoothRequestOptions,
  BluetoothServiceLike,
  RequestDitooDeviceOptions,
  WebBluetoothTransportOptions,
} from './transport/web-bluetooth.js';
