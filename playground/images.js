import { decodeAnimation, encodeImageAnimation, rgbaToRgb } from '../dist/index.js';
import { $, action, drawMatrix, getClient, slotOptions, upload } from './shared.js';

export const title = 'Images';

const MAX_FRAMES = 60;

// Drops frames but keeps the total time.
const thin = (frames, keep) => {
  if (frames.length <= keep) {
    return frames;
  }

  const picked = [];

  for (let i = 0; i < keep; i += 1) {
    const from = Math.floor((i * frames.length) / keep);
    const to = Math.floor(((i + 1) * frames.length) / keep);
    const timeMs = frames.slice(from, to).reduce((sum, frame) => sum + frame.timeMs, 0);
    picked.push({ pixels: frames[from].pixels, timeMs: Math.min(timeMs, 0xffff) });
  }

  return picked;
};

export const mount = (panel) => {
  panel.innerHTML = `
    <section>
      <h3>Image or GIF</h3>
      <p>PNG, JPG, WebP, GIF (animated too) or a .divoom16 file.</p>
      <div class="row"><input type="file" accept="image/*,.divoom16" data-file /></div>
      <div class="row">
        Fit
        <select data-fit>
          <option value="contain">Whole image</option>
          <option value="cover">Fill, crop edges</option>
          <option value="stretch">Stretch</option>
        </select>
        <select data-smoothing>
          <option value="pixelated">Pixel art</option>
          <option value="smooth">Photo</option>
        </select>
      </div>
      <div class="row">Background <input type="color" value="#000000" data-background /></div>
      <div class="row"><button data-send disabled>Send</button></div>
      <div class="row">
        Keep in Custom slot <select data-save-slot>${slotOptions}</select> <button data-save disabled>Save</button>
      </div>
      <p data-info></p>
    </section>
    <section>
      <h3>Preview</h3>
      <canvas width="16" height="16" data-preview></canvas>
    </section>
  `;

  const preview = $('[data-preview]', panel);
  const scratch = document.createElement('canvas');
  scratch.width = 16;
  scratch.height = 16;
  const context = scratch.getContext('2d', { willReadFrequently: true });
  let frames = [];
  let raw;
  let timer;

  const rect = (width, height) => {
    const fit = $('[data-fit]', panel).value;

    if (fit === 'stretch') {
      return [0, 0, 16, 16];
    }

    const scale = (fit === 'cover' ? Math.max : Math.min)(16 / width, 16 / height);
    const w = width * scale;
    const h = height * scale;
    return [(16 - w) / 2, (16 - h) / 2, w, h];
  };

  // Draws the image at 16x16 and returns RGB.
  const shrink = (source, width, height) => {
    context.imageSmoothingEnabled = $('[data-smoothing]', panel).value === 'smooth';
    context.imageSmoothingQuality = 'high';
    context.fillStyle = $('[data-background]', panel).value;
    context.fillRect(0, 0, 16, 16);
    context.drawImage(source, ...rect(width, height));
    return rgbaToRgb(context.getImageData(0, 0, 16, 16).data);
  };

  const decodeFrames = async (file) => {
    if ('ImageDecoder' in window && (await ImageDecoder.isTypeSupported(file.type))) {
      const decoder = new ImageDecoder({ data: await file.arrayBuffer(), type: file.type });
      await decoder.tracks.ready;
      const count = decoder.tracks.selectedTrack.frameCount;
      const decoded = [];

      for (let i = 0; i < count; i += 1) {
        const { image } = await decoder.decode({ frameIndex: i });
        // GIFs often say 0 or 10 ms, which browsers show as 100 ms.
        const timeMs = image.duration ? Math.max(20, Math.round(image.duration / 1000)) : 100;
        decoded.push({
          pixels: shrink(image, image.displayWidth, image.displayHeight),
          timeMs: count === 1 ? 1000 : timeMs,
        });
        image.close();
      }

      decoder.close();
      return decoded;
    }

    const bitmap = await createImageBitmap(file);
    return [{ pixels: shrink(bitmap, bitmap.width, bitmap.height), timeMs: 1000 }];
  };

  const play = () => {
    clearTimeout(timer);
    let index = 0;
    const step = () => {
      const frame = frames[index];

      if (!frame) {
        return;
      }

      drawMatrix(preview, frame.pixels);
      index = (index + 1) % frames.length;

      if (frames.length > 1) {
        timer = setTimeout(step, frame.timeMs);
      }
    };
    step();
  };

  const load = async () => {
    const file = $('[data-file]', panel).files[0];

    if (!file) {
      return;
    }

    raw = undefined;
    let note = '';

    try {
      if (file.name.endsWith('.divoom16')) {
        raw = new Uint8Array(await file.arrayBuffer());
        frames = decodeAnimation(raw).map((frame) => ({ pixels: frame.pixels, timeMs: frame.timeMs }));
      } else {
        const all = await decodeFrames(file);
        frames = thin(all, MAX_FRAMES);

        if (all.length > frames.length) {
          note = ` (thinned from ${all.length})`;
        }
      }

      const bytes = raw?.length ?? encodeImageAnimation(frames).length;
      $('[data-info]', panel).textContent = `${frames.length} frame${frames.length === 1 ? '' : 's'}${note}, ${bytes} bytes to send`;
      $('[data-send]', panel).disabled = false;
      $('[data-save]', panel).disabled = false;
      play();
    } catch (error) {
      $('[data-info]', panel).textContent = `Could not read ${file.name}: ${error.message}`;
      $('[data-send]', panel).disabled = true;
      $('[data-save]', panel).disabled = true;
    }
  };

  $('[data-file]', panel).onchange = load;

  for (const selector of ['[data-fit]', '[data-smoothing]', '[data-background]']) {
    $(selector, panel).onchange = load;
  }

  $('[data-send]', panel).onclick = action('Image', () =>
    upload(`${frames.length} frame${frames.length === 1 ? '' : 's'}`, (options) =>
      raw ? getClient().sendAnimation(raw, options) : getClient().sendFrames(frames, options),
    ),
  );
  $('[data-save]', panel).onclick = action('Save', () => {
    const slot = Number($('[data-save-slot]', panel).value);
    return upload(`Custom slot ${slot + 1}`, (options) => getClient().saveSlot(slot, raw ?? encodeImageAnimation(frames), options));
  });
};
