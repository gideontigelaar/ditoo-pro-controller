import { DEFAULT_MAX_TEXT_FRAMES, MAX_MARQUEE_LENGTH, measureText, renderText } from '../dist/index.js';
import { $, action, drawMatrix, getClient, parseColor, upload } from './shared.js';

export const title = 'Text';

export const mount = (panel) => {
  panel.innerHTML = `
    <section>
      <h3>Text</h3>
      <p>The library's 5x7 font. Wider text scrolls.</p>
      <div class="row"><input type="text" value="Hello World" data-text /></div>
      <div class="row">
        Text <input type="color" value="#ffd400" data-color />
        Background <input type="color" value="#000000" data-background />
      </div>
      <label class="row">Speed <input type="range" min="20" max="200" value="60" data-speed /> <span data-speed-label></span></label>
      <label class="row">Frames at most <input type="number" min="1" max="300" value="${DEFAULT_MAX_TEXT_FRAMES}" data-max /></label>
      <div class="row"><button data-time>Current time</button></div>
      <div class="row"><button data-send>Send</button></div>
      <p data-info></p>
    </section>
    <section>
      <h3>Preview</h3>
      <canvas width="16" height="16" data-preview></canvas>
    </section>
    <section>
      <h3>Speaker text</h3>
      <p>Scrolled by the speaker itself, until another screen shows.</p>
      <div class="row">
        <input type="text" maxlength="${MAX_MARQUEE_LENGTH}" value="Hello Ditoo" data-marquee-text />
        <input type="color" value="#ffffff" data-marquee-color />
      </div>
      <label class="row">Speed <input type="number" min="1" max="30" value="15" data-marquee-speed /> 1 is slow, 30 is fast</label>
      <div class="row"><button data-marquee>Send</button></div>
    </section>
  `;

  const preview = $('[data-preview]', panel);
  let timer;

  const options = () => ({
    color: parseColor($('[data-color]', panel).value),
    background: parseColor($('[data-background]', panel).value),
    timeMs: Number($('[data-speed]', panel).value),
    maxFrames: Number($('[data-max]', panel).value),
  });

  const update = () => {
    const text = $('[data-text]', panel).value;
    $('[data-speed-label]', panel).textContent = `${$('[data-speed]', panel).value} ms per pixel`;
    let frames;

    try {
      frames = renderText(text, options());
    } catch (error) {
      $('[data-info]', panel).textContent = error.message;
      return;
    }

    $('[data-info]', panel).textContent = `${measureText(text)} pixels wide, ${frames.length} frame${frames.length === 1 ? '' : 's'}`;

    clearTimeout(timer);
    let index = 0;
    const step = () => {
      const frame = frames[index];
      drawMatrix(preview, frame.pixels);
      index = (index + 1) % frames.length;

      if (frames.length > 1) {
        timer = setTimeout(step, frame.timeMs);
      }
    };
    step();
  };

  for (const input of panel.querySelectorAll('input')) {
    input.oninput = update;
  }

  $('[data-time]', panel).onclick = () => {
    $('[data-text]', panel).value = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    update();
  };
  $('[data-send]', panel).onclick = action('Text', () => {
    const text = $('[data-text]', panel).value;
    return upload(`"${text}"`, (progress) => getClient().sendText(text, { ...options(), ...progress }));
  });

  $('[data-marquee]', panel).onclick = action('Speaker text', async () => {
    const text = $('[data-marquee-text]', panel).value;
    await getClient().showMarquee(text, {
      color: parseColor($('[data-marquee-color]', panel).value),
      speed: Number($('[data-marquee-speed]', panel).value),
    });
    return `"${text}"`;
  });

  update();
};
