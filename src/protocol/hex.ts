export const bytesToHex = (bytes: Uint8Array): string => {
  let out = '';

  for (const byte of bytes) {
    out += byte.toString(16).padStart(2, '0');
  }

  return out;
};

/** Accepts spaces between bytes, like "bd 19 ff". */
export const hexToBytes = (hex: string): Uint8Array => {
  const clean = hex.replace(/\s+/g, '');

  if (clean.length % 2 !== 0) {
    throw new RangeError(`Hex string must have an even length, got ${clean.length}`);
  }

  if (clean.length > 0 && !/^[0-9a-fA-F]+$/.test(clean)) {
    throw new RangeError(`Invalid hex string: ${hex}`);
  }

  const bytes = new Uint8Array(clean.length / 2);

  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }

  return bytes;
};
