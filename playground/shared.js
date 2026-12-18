import { SLOT_COUNT } from '../dist/index.js';

// Client, log and uploads, shared by the tabs.

export const $ = (selector, root = document) => root.querySelector(selector);

let client;
const clientListeners = new Set();
export const getClient = () => client;
export const setClient = (next) => {
  client = next;
  clientListeners.forEach((listener) => listener(next));
};
// Connect makes a new client, so tabs can resubscribe.
export const onClientChange = (listener) => clientListeners.add(listener);

const time = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export const log = (message, kind = '') => {
  const entry = document.createElement('li');
  entry.className = kind;
  entry.textContent = `${time()}  ${message}`;
  $('#log').prepend(entry);
};

export const since = (started) => `${Math.round(performance.now() - started)} ms`;

// Logs the result or the error.
export const action = (label, task) => async (event) => {
  if (!client?.connected) {
    log(`${label}: connect first`, 'error');
    return;
  }

  try {
    const result = await task(event);
    log(`${label}${result === undefined ? '' : `: ${result}`}`, 'ok');
  } catch (error) {
    log(`${label}: ${error.name === 'AbortError' ? 'aborted' : error.message}`, 'error');
  }
};

let running;

// A new upload aborts the last one.
export const upload = async (label, send) => {
  running?.abort();
  const controller = new AbortController();
  running = controller;
  const progress = $('#progress');
  progress.value = 0;
  $('#upload-label').textContent = label;
  $('#abort').disabled = false;

  const started = performance.now();

  try {
    await send({
      signal: controller.signal,
      onProgress: ({ sentPackets, totalPackets }) => {
        progress.value = sentPackets / totalPackets;
        $('#upload-label').textContent = `${label}: ${sentPackets}/${totalPackets}`;
      },
    });
    return `${label} in ${since(started)}`;
  } finally {
    if (running === controller) {
      running = undefined;
      progress.value = 0;
      $('#abort').disabled = true;
      $('#upload-label').textContent = 'No upload running';
    }
  }
};

export const abortUpload = () => running?.abort();

// Custom 1 to 3, like in the app.
export const slotOptions = Array.from({ length: SLOT_COUNT }, (_, i) => `<option value="${i}">${i + 1}</option>`).join('');

export const rgbImage = (colorAt) => {
  const pixels = new Uint8Array(16 * 16 * 3);

  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      pixels.set(colorAt(x, y), (y * 16 + x) * 3);
    }
  }

  return pixels;
};

export const parseColor = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
export const toHex = (rgb) => `#${rgb.map((c) => c.toString(16).padStart(2, '0')).join('')}`;

// One canvas pixel per LED; CSS scales it up.
export const drawMatrix = (canvas, pixels) => {
  canvas.width = 16;
  canvas.height = 16;
  const context = canvas.getContext('2d');
  const image = context.createImageData(16, 16);

  for (let i = 0; i < 256; i += 1) {
    image.data.set([pixels[i * 3], pixels[i * 3 + 1], pixels[i * 3 + 2], 255], i * 4);
  }

  context.putImageData(image, 0, 0);
};
