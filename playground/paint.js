import { encodeImage } from '../dist/index.js';
import { $, action, getClient, log, parseColor, since, slotOptions, toHex, upload } from './shared.js';

export const title = 'Paint';

const SIZE = 16;
const CELL = 24;
const SWATCHES = ['#000000', '#ffffff', '#ff0000', '#ff8c00', '#ffd400', '#00c853', '#00b8d4', '#2962ff', '#aa00ff', '#ff4081', '#795548', '#9e9e9e'];

export const mount = (panel) => {
  panel.innerHTML = `
    <section>
      <h3>Canvas</h3>
      <canvas class="paint" width="${SIZE * CELL}" height="${SIZE * CELL}" data-canvas></canvas>
      <p data-stats></p>
    </section>
    <section>
      <h3>Brush</h3>
      <div class="row" data-tools>
        <label><input type="radio" name="tool" value="pen" checked /> Pen</label>
        <label><input type="radio" name="tool" value="eraser" /> Eraser</label>
        <label><input type="radio" name="tool" value="fill" /> Fill</label>
        <label><input type="radio" name="tool" value="picker" /> Picker</label>
      </div>
      <div class="row"><input type="color" value="#ff8c00" data-color /> <span>Shortcut: hold Alt to pick</span></div>
      <div class="row swatches" data-swatches></div>
      <div class="row">
        <button data-undo>Undo</button>
        <button data-clear>Clear</button>
        <button data-fill-all>Fill all</button>
      </div>
      <h3>Send</h3>
      <label class="row"><input type="checkbox" data-live checked /> Send after every change</label>
      <label class="row"><input type="checkbox" data-still /> As stills (44), without the loading icon</label>
      <div class="row">
        <button data-send>Send now</button>
        <button data-download>Download .divoom16</button>
      </div>
      <div class="row">
        Keep in Custom slot <select data-save-slot>${slotOptions}</select> <button data-save>Save</button>
      </div>
    </section>
  `;

  const canvas = $('[data-canvas]', panel);
  const context = canvas.getContext('2d');
  let pixels = new Uint8Array(SIZE * SIZE * 3);
  const history = [];
  let painting = false;
  let sending = false;
  let dirty = false;
  let sent;

  const color = () => parseColor($('[data-color]', panel).value);
  const tool = () => panel.querySelector('[name="tool"]:checked').value;
  const at = (x, y) => [...pixels.subarray((y * SIZE + x) * 3, (y * SIZE + x) * 3 + 3)];
  const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
  const sameImage = (a, b) => a.every((value, i) => value === b[i]);

  const render = () => {
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        context.fillStyle = toHex(at(x, y));
        context.fillRect(x * CELL, y * CELL, CELL, CELL);
      }
    }

    context.strokeStyle = 'rgba(128, 128, 128, 0.25)';

    for (let i = 1; i < SIZE; i += 1) {
      context.beginPath();
      context.moveTo(i * CELL + 0.5, 0);
      context.lineTo(i * CELL + 0.5, SIZE * CELL);
      context.moveTo(0, i * CELL + 0.5);
      context.lineTo(SIZE * CELL, i * CELL + 0.5);
      context.stroke();
    }

    const colors = new Set();

    for (let i = 0; i < pixels.length; i += 3) {
      colors.add(toHex([pixels[i], pixels[i + 1], pixels[i + 2]]));
    }

    $('[data-stats]', panel).textContent = `${colors.size} ${colors.size === 1 ? 'colour' : 'colours'}, ${encodeImage(pixels).length} bytes to send`;
  };

  const remember = () => {
    history.push(pixels.slice());

    if (history.length > 50) {
      history.shift();
    }
  };

  const fill = (x, y, rgb) => {
    const target = at(x, y);

    if (same(target, rgb)) {
      return;
    }

    const stack = [[x, y]];

    while (stack.length > 0) {
      const [cx, cy] = stack.pop();

      if (cx < 0 || cy < 0 || cx >= SIZE || cy >= SIZE || !same(at(cx, cy), target)) {
        continue;
      }

      pixels.set(rgb, (cy * SIZE + cx) * 3);
      stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }
  };

  const cellOf = (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((event.clientX - rect.left) / rect.width) * SIZE);
    const y = Math.floor(((event.clientY - rect.top) / rect.height) * SIZE);
    return x >= 0 && y >= 0 && x < SIZE && y < SIZE ? [x, y] : undefined;
  };

  const apply = (event) => {
    const cell = cellOf(event);

    if (!cell) {
      return;
    }

    const [x, y] = cell;
    const current = event.altKey ? 'picker' : tool();

    if (current === 'picker') {
      $('[data-color]', panel).value = toHex(at(x, y));
    } else if (current === 'fill') {
      fill(x, y, color());
    } else {
      pixels.set(current === 'eraser' ? [0, 0, 0] : color(), (y * SIZE + x) * 3);
    }

    render();
  };

  const send = async (snapshot) => {
    if (!$('[data-still]', panel).checked) {
      return upload('Painting', (options) => getClient().sendImage(snapshot, options));
    }

    const started = performance.now();
    await getClient().sendStill(snapshot);
    return `still in ${since(started)}`;
  };

  // Wait for the running upload, then send the latest drawing.
  const sendLatest = async () => {
    if (!getClient()?.connected) {
      return;
    }

    if (sending) {
      dirty = true;
      return;
    }

    sending = true;

    try {
      do {
        dirty = false;
        const snapshot = pixels.slice();

        if (!sent || !sameImage(snapshot, sent)) {
          log(`Paint: ${await send(snapshot)}`, 'ok');
          sent = snapshot;
        }
      } while (dirty);
    } catch (error) {
      sent = undefined;
      log(`Paint: ${error.name === 'AbortError' ? 'aborted' : error.message}`, 'error');
    } finally {
      sending = false;
    }
  };

  const changed = () => {
    if ($('[data-live]', panel).checked) {
      sendLatest();
    }
  };

  canvas.addEventListener('pointerdown', (event) => {
    painting = true;
    canvas.setPointerCapture(event.pointerId);
    remember();
    apply(event);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (painting && tool() !== 'fill') {
      apply(event);
    }
  });
  canvas.addEventListener('pointerup', () => {
    if (!painting) {
      return;
    }

    painting = false;

    // Picker clicks change nothing, so skip their undo step.
    if (sameImage(pixels, history.at(-1))) {
      history.pop();
    }

    changed();
  });

  for (const hex of SWATCHES) {
    const swatch = document.createElement('button');
    swatch.className = 'swatch';
    swatch.style.background = hex;
    swatch.title = hex;
    swatch.onclick = () => ($('[data-color]', panel).value = hex);
    $('[data-swatches]', panel).append(swatch);
  }

  $('[data-undo]', panel).onclick = () => {
    if (history.length === 0) {
      return;
    }

    pixels = history.pop();
    render();
    changed();
  };
  $('[data-clear]', panel).onclick = () => {
    remember();
    pixels = new Uint8Array(SIZE * SIZE * 3);
    render();
    changed();
  };
  $('[data-fill-all]', panel).onclick = () => {
    remember();
    const rgb = color();

    for (let i = 0; i < SIZE * SIZE; i += 1) {
      pixels.set(rgb, i * 3);
    }

    render();
    changed();
  };
  $('[data-send]', panel).onclick = action('Paint', () => send(pixels.slice()));
  $('[data-save]', panel).onclick = action('Save', () => {
    const slot = Number($('[data-save-slot]', panel).value);
    return upload(`Custom slot ${slot + 1}`, (options) => getClient().saveSlot(slot, encodeImage(pixels), options));
  });
  $('[data-download]', panel).onclick = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([encodeImage(pixels)]));
    link.download = 'drawing.divoom16';
    link.click();
    URL.revokeObjectURL(link.href);
  };

  render();
};
