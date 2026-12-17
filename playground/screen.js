import { $, action, drawMatrix, getClient, parseColor, rgbImage, since, upload } from './shared.js';

export const title = 'Screen';

const COLORS = {
  Red: [255, 0, 0],
  Green: [0, 255, 0],
  Blue: [0, 0, 255],
  White: [255, 255, 255],
  Black: [0, 0, 0],
};

const PATTERNS = {
  Gradient: (x, y) => [x * 17, y * 17, 255 - x * 17],
  Checkerboard: (x, y) => ((x + y) % 2 ? [255, 255, 255] : [0, 0, 0]),
  Rainbow: (x) => hsl((x * 360) / 16),
  Border: (x, y) => (x === 0 || y === 0 || x === 15 || y === 15 ? [232, 89, 12] : [0, 0, 0]),
};

const hsl = (hue) => {
  const f = (n) => {
    const k = (n + hue / 30) % 12;
    return Math.round(255 * (0.5 - 0.5 * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
};

const bouncingDot = () =>
  Array.from({ length: 16 }, (_, step) => {
    const at = step < 8 ? step * 2 : 30 - step * 2;
    return rgbImage((x, y) => (x === at && y === at ? [255, 255, 0] : [0, 0, 40]));
  });

export const mount = (panel) => {
  panel.innerHTML = `
    <section>
      <h3>Solid colours</h3>
      <p>One colour tests the 1 bpp encoding.</p>
      <div class="row" data-colors></div>
      <div class="row">
        <input type="color" value="#e8590c" data-custom />
        <button data-send-custom>Send colour</button>
      </div>
    </section>
    <section>
      <h3>Test patterns</h3>
      <div class="row" data-patterns></div>
      <div class="row"><button data-dot>Bouncing dot (16 frames)</button></div>
    </section>
    <section>
      <h3>Last sent</h3>
      <canvas width="16" height="16" data-preview></canvas>
      <label class="row"><input type="checkbox" data-still /> Send pictures as stills (44), without the loading icon</label>
    </section>
  `;

  const preview = $('[data-preview]', panel);
  const sendImage = (label, pixels) =>
    action(label, async () => {
      drawMatrix(preview, pixels);

      if (!$('[data-still]', panel).checked) {
        return upload(label, (options) => getClient().sendImage(pixels, options));
      }

      const started = performance.now();
      await getClient().sendStill(pixels);
      return `still in ${since(started)}`;
    });

  for (const [name, rgb] of Object.entries(COLORS)) {
    const button = document.createElement('button');
    button.textContent = name;
    button.onclick = sendImage(
      name,
      rgbImage(() => rgb),
    );
    $('[data-colors]', panel).append(button);
  }

  $('[data-send-custom]', panel).onclick = (event) => {
    const rgb = parseColor($('[data-custom]', panel).value);
    return sendImage(
      'Custom colour',
      rgbImage(() => rgb),
    )(event);
  };

  for (const [name, colorAt] of Object.entries(PATTERNS)) {
    const button = document.createElement('button');
    button.textContent = name;
    button.onclick = sendImage(name, rgbImage(colorAt));
    $('[data-patterns]', panel).append(button);
  }

  $('[data-dot]', panel).onclick = action('Bouncing dot', () => {
    const frames = bouncingDot();
    drawMatrix(preview, frames[0]);
    return upload('Bouncing dot', (options) => getClient().sendFrames(frames, { ...options, timeMs: 80 }));
  });
};
