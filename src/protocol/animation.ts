import { Command } from './command.js';
import { assertIntRange, encodePacket } from './packet.js';

// Opcode 8b: a start packet with the size, then numbered chunks of up to 256 bytes.
// Terminate cancels an unfinished upload.
export const AnimationControlWord = {
  StartSending: 0,
  SendingData: 1,
  TerminateSending: 2,
} as const;

export type AnimationControlWordValue = (typeof AnimationControlWord)[keyof typeof AnimationControlWord];

export const MAX_ANIMATION_CHUNK_BYTES = 256;

export interface AnimationCommand {
  readonly controlWord: AnimationControlWordValue;
  readonly fileSize?: number;
  readonly offsetId?: number;
  readonly imagePart?: Uint8Array;
}

export const encodeAnimationPayload = (cmd: AnimationCommand): Uint8Array => {
  if (cmd.controlWord === AnimationControlWord.TerminateSending) {
    return new Uint8Array([cmd.controlWord]);
  }

  const fileSize = cmd.fileSize;

  if (fileSize === undefined) {
    throw new RangeError('fileSize is required for StartSending and SendingData');
  }

  assertIntRange(fileSize, 0, 0xffffffff, 'fileSize');

  if (cmd.controlWord === AnimationControlWord.StartSending) {
    const out = new Uint8Array(5);
    out[0] = cmd.controlWord;
    new DataView(out.buffer).setUint32(1, fileSize, true);
    return out;
  }

  const offsetId = cmd.offsetId;

  if (offsetId === undefined) {
    throw new RangeError('offsetId is required for SendingData');
  }

  assertIntRange(offsetId, 0, 0xffff, 'offsetId');

  const imagePart = cmd.imagePart ?? new Uint8Array(0);

  if (imagePart.length > MAX_ANIMATION_CHUNK_BYTES) {
    throw new RangeError(`imagePart length ${imagePart.length} exceeds maximum ${MAX_ANIMATION_CHUNK_BYTES}`);
  }

  const out = new Uint8Array(7 + imagePart.length);
  const view = new DataView(out.buffer);
  out[0] = cmd.controlWord;
  view.setUint32(1, fileSize, true);
  view.setUint16(5, offsetId, true);
  out.set(imagePart, 7);
  return out;
};

export const encodeAnimationPacket = (cmd: AnimationCommand): Uint8Array => encodePacket(Command.Animation, encodeAnimationPayload(cmd));

// Opcode 44: one encoded frame, shown at once and without the loading icon of an upload.
export const encodeStillPacket = (frame: Uint8Array): Uint8Array => {
  if (frame.length === 0) {
    throw new RangeError('Frame data must not be empty');
  }

  const payload = new Uint8Array(4 + frame.length);
  payload.set([0x00, 0x0a, 0x0a, 0x04]);
  payload.set(frame, 4);
  return encodePacket(Command.SetBoxColor, payload);
};

export const encodeAnimationPackets = (animation: Uint8Array): Uint8Array[] => {
  if (animation.length === 0) {
    throw new RangeError('Animation data must not be empty');
  }

  const packets = [encodeAnimationPacket({ controlWord: AnimationControlWord.StartSending, fileSize: animation.length })];

  for (let offset = 0, offsetId = 0; offset < animation.length; offset += MAX_ANIMATION_CHUNK_BYTES, offsetId += 1) {
    packets.push(
      encodeAnimationPacket({
        controlWord: AnimationControlWord.SendingData,
        fileSize: animation.length,
        offsetId,
        imagePart: animation.subarray(offset, offset + MAX_ANIMATION_CHUNK_BYTES),
      }),
    );
  }

  return packets;
};
