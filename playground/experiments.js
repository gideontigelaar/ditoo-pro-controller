import { GLYPH_HEIGHT, bytesToHex, encodePacket, glyphColumns, hexToBytes } from '../dist/index.js';
import { $, action, getClient, log, onClientChange, parseColor } from './shared.js';

export const title = 'Experiments';

// Opcode 45 presets to try.
const MODES = [
  ['Clock n with weather and date', (_, n) => [0x00, 0x01, n, 0x01, 0x01, 0x01, 0x01]],
  ['Light mode n', ([r, g, b], n) => [0x01, n, r, g, b, 100, 0x01, 0x00, 0x00, 0x00]],
  ['Effect n', (_, n) => [0x03, n]],
  ['Lyrics', () => [0x06, 0x00, 0x00, 0x00]],
];

const parseByte = (text) => {
  const value = Number.parseInt(text.trim().replace(/^0x/i, ''), 16);

  if (!(value >= 0 && value <= 0xff)) {
    throw new RangeError(`Not a byte: ${text}`);
  }

  return value;
};

export const mount = (panel) => {
  panel.innerHTML = `
    <section>
      <h3>Raw command</h3>
      <p>Hex bytes, without framing.</p>
      <div class="row">Opcode <input type="text" value="46" size="4" data-opcode /></div>
      <div class="row">Payload <input type="text" placeholder="e.g. 19 ff" data-payload /></div>
      <div class="row">
        <label><input type="checkbox" checked data-wait /> Wait for a reply to opcode</label>
        <input type="text" size="4" placeholder="same" data-reply />
      </div>
      <div class="row">Reply starts with <input type="text" placeholder="nothing" data-prefix /></div>
      <div class="row"><button data-send>Send</button></div>
      <div class="row"><label><input type="checkbox" data-unsolicited /> Log messages the speaker sends by itself</label></div>
    </section>
    <section>
      <h3>Display presets (45)</h3>
      <p>Shows the mode after each press.</p>
      <div class="row">Colour <input type="color" value="#ff8c00" data-mode-color /> n <input type="number" min="0" max="255" value="0" data-mode-n /></div>
      <div class="row"><button data-read-mode>Read the current mode</button></div>
      <div data-modes></div>
    </section>
    <section>
      <h3>Settings</h3>
      <p>Opcode in brackets.</p>
      <div class="row" data-setting="Song title (83)">
        Song title (83) <button data-op="83" data-bytes="01">On</button> <button data-op="83" data-bytes="00">Off</button>
      </div>
      <div class="row" data-setting="Sound source (05)">
        Sound source (05)
        <select data-field="n">
          <option value="0">Bluetooth</option>
          <option value="3">SD card</option>
          <option value="7">USB</option>
          <option value="2">Line in</option>
        </select>
        <button data-op="05" data-bytes="n">Send</button>
      </div>
      <div class="row" data-setting="SD play mode (b9)">
        SD play mode (b9) <input type="number" min="0" max="255" value="0" data-field="n" />
        <button data-op="b9" data-bytes="n">Send</button>
      </div>
      <div class="row" data-setting="Weather (5f)">
        Weather (5f)
        <label><input type="number" min="-128" max="127" value="21" data-field="t" /> °C</label>
        <label>Icon <input type="number" min="0" max="255" value="1" data-field="icon" /></label>
        <button data-op="5f" data-bytes="t icon">Send</button>
      </div>
      <div data-setting="Sleep (40)">
        <p>Sleep (40)</p>
        <div class="row">
          <label>Minutes <input type="number" min="1" max="255" value="30" data-field="minutes" /></label>
          <label>Mode <input type="number" min="0" max="255" value="0" data-field="mode" /></label>
          <label>Volume <input type="number" min="0" max="100" value="50" data-field="volume" /></label>
        </div>
        <div class="row">
          <label>Light <input type="color" value="#ff8c00" data-field="color" /></label>
          <label>Brightness <input type="number" min="0" max="100" value="50" data-field="brightness" /></label>
          <button data-op="40" data-bytes="minutes mode 01 00 00 volume rgb brightness">On</button>
          <button data-op="40" data-bytes="minutes mode 00 00 00 volume rgb brightness">Off</button>
        </div>
      </div>
    </section>
    <section>
      <h3>Startup and timing</h3>
      <p>Startup settings show after a restart.</p>
      <div class="row" data-setting="Startup screen (8a)">
        Startup screen (8a) <input type="number" min="0" max="255" value="0" data-field="n" />
        <button data-op="8a" data-bytes="01 n">Set</button>
        <button data-op="8a" data-bytes="00" data-wait>Read</button>
      </div>
      <div class="row" data-setting="Startup sound (1c)">
        Startup sound (1c) <button data-op="1c" data-bytes="01">On</button> <button data-op="1c" data-bytes="00">Off</button>
      </div>
      <div class="row" data-setting="Startup sound volume (bb)">
        Startup sound volume (bb) <input type="number" min="0" max="15" value="8" data-field="n" />
        <button data-op="bb" data-bytes="n">Send</button>
      </div>
      <div class="row" data-setting="Sound control (a7)">
        Sound control (a7) <button data-op="a7" data-bytes="01">On</button> <button data-op="a7" data-bytes="00">Off</button>
        <button data-op="a8" data-bytes="" data-wait>Read</button>
      </div>
      <div class="row" data-setting="Animation speed (16)">
        Animation speed (16) <input type="number" min="0" max="255" value="1" data-field="n" />
        <button data-op="16" data-bytes="n">Send</button>
      </div>
      <div class="row" data-setting="Custom screen time (bd 1b)">
        Custom screen time (bd 1b) <input type="number" min="0" max="65535" value="5" data-field="n" />
        <button data-op="bd" data-bytes="1b n16">Send</button>
      </div>
    </section>
    <section>
      <h3>Reads</h3>
      <p>Raw replies. No answer in 3 s shows an error.</p>
      <div class="row" data-setting="Read">
        <button data-op="0b" data-bytes="" data-wait>Play status (0b)</button>
        <button data-op="bd" data-bytes="2e" data-wait>Clock (bd 2e)</button>
        <button data-op="bd" data-bytes="18" data-wait>Power-on channel (bd 18)</button>
        <button data-op="bd" data-bytes="2b 00" data-wait>Device info (bd 2b)</button>
      </div>
      <div class="row" data-setting="Read">
        <button data-op="73" data-bytes="" data-wait>Weather display (73)</button>
        <button data-op="59" data-bytes="" data-wait>Temperature (59)</button>
        <button data-op="53" data-bytes="" data-wait>Reminders (53)</button>
        <button data-op="b3" data-bytes="" data-wait>Energy saving (b3)</button>
        <button data-op="13" data-bytes="" data-wait>Standby (13)</button>
      </div>
    </section>
    <section>
      <h3>More</h3>
      <p>Each waits for an answer.</p>
      <div class="row">
        Celebration (54), slot <input type="number" min="0" max="9" value="0" data-celebration-slot /> in
        <input type="number" min="1" max="1440" value="2" data-celebration-minutes /> min
        <input type="text" maxlength="15" value="Hello" data-celebration-text />
        <button data-celebration="on">Set</button> <button data-celebration="off">Off</button>
      </div>
      <div class="row" data-setting="Notification (50)">
        Notification (50) <input type="number" min="0" max="255" value="1" data-field="n" />
        <button data-op="50" data-bytes="n" data-wait>Send</button>
      </div>
      <div class="row" data-setting="Equalizer (bd 32)">
        Equalizer (bd 32) <input type="number" min="0" max="255" value="0" data-field="n" />
        <button data-op="bd" data-bytes="32 n" data-wait>Send</button>
      </div>
      <div class="row" data-setting="Key light effect (bd 33)">
        Key light effect (bd 33) <input type="number" min="0" max="255" value="0" data-field="n" />
        <button data-op="bd" data-bytes="33 n" data-wait>Send</button>
      </div>
    </section>
    <section>
      <h3>Speaker text</h3>
      <p>Scrolled by the speaker itself. Show something else to stop it.</p>
      <div class="row">
        <input type="text" maxlength="255" value="Hello Ditoo" data-marquee-text /> <input type="color" value="#ffffff" data-marquee-color />
        Speed <input type="number" min="1" max="30" value="15" data-marquee-speed /> <button data-marquee>Send</button>
      </div>
    </section>
  `;

  const client = () => getClient();

  const send = async (opcode, payload, replyOpcode, prefix) => {
    const packet = encodePacket(opcode, new Uint8Array(payload));

    if (replyOpcode === undefined) {
      await client().sendPacket(packet);
      return `sent ${bytesToHex(packet)}`;
    }

    const reply = await client().exchange(packet, replyOpcode, { prefix, timeoutMs: 3000 });
    return `${reply.ack ? 'accepted' : `rejected (${reply.ackByte})`}, data ${bytesToHex(reply.data) || 'none'}`;
  };

  $('[data-send]', panel).onclick = action('Raw', () => {
    const opcode = parseByte($('[data-opcode]', panel).value);
    const payload = [...hexToBytes($('[data-payload]', panel).value)];
    const replyText = $('[data-reply]', panel).value;
    const wait = $('[data-wait]', panel).checked;
    const prefix = hexToBytes($('[data-prefix]', panel).value);
    return send(opcode, payload, wait ? (replyText ? parseByte(replyText) : opcode) : undefined, prefix);
  });

  let unsubscribe;
  const watch = () => {
    unsubscribe?.();
    unsubscribe = undefined;

    if ($('[data-unsolicited]', panel).checked && client()) {
      unsubscribe = client().onResponse((reply) => {
        log(`Speaker sent ${reply.originalCommand.toString(16)}: ${bytesToHex(reply.data) || 'no data'}`);
      });
    }
  };
  $('[data-unsolicited]', panel).onchange = watch;
  onClientChange(watch);

  for (const [name, bytes] of MODES) {
    const button = document.createElement('button');
    button.textContent = `${name}`;
    button.onclick = action(`Display mode: ${name}`, async () => {
      const color = parseColor($('[data-mode-color]', panel).value);
      const payload = bytes(color, Number($('[data-mode-n]', panel).value));
      await client().setBoxMode(new Uint8Array(payload));
      const { mode } = await client().getState();
      return `45 ${bytesToHex(new Uint8Array(payload))}, the speaker now reports mode ${mode}`;
    });
    const row = document.createElement('div');
    row.className = 'row';
    row.append(button);
    $('[data-modes]', panel).append(row);
  }

  $('[data-read-mode]', panel).onclick = action('Display mode', async () => `mode ${(await client().getState()).mode}`);

  // data-bytes: hex bytes or field names. n16 is two bytes, rgb the colour.
  const payload = (button) => {
    const setting = button.closest('[data-setting]');
    const field = (name) => $(`[data-field="${name}"]`, setting);
    return button.dataset.bytes
      .split(' ')
      .filter(Boolean)
      .flatMap((token) => {
        if (/^[0-9a-f]{2}$/.test(token)) {
          return [Number.parseInt(token, 16)];
        }

        if (token === 'rgb') {
          return parseColor(field('color').value);
        }

        const wide = token.endsWith('16');
        const value = Number(field(wide ? token.slice(0, -2) : token).value);
        return wide ? [value & 0xff, (value >> 8) & 0xff] : [value & 0xff];
      });
  };
  // bd replies start with the selector.
  panel.querySelectorAll('[data-op]').forEach((button) => {
    const opcode = Number.parseInt(button.dataset.op, 16);
    const name = `${button.closest('[data-setting]').dataset.setting} ${button.textContent}`;
    button.onclick = action(name, () => {
      const bytes = payload(button);
      const prefix = opcode === 0xbd ? new Uint8Array(bytes.slice(0, 1)) : undefined;
      return send(opcode, bytes, 'wait' in button.dataset ? opcode : undefined, prefix);
    });
  });

  // Slot, on, month, day, hour, minute, animation, then 16 characters.
  panel.querySelectorAll('[data-celebration]').forEach((button) => {
    const on = button.dataset.celebration === 'on';
    button.onclick = action(`Celebration ${on ? 'set' : 'off'}`, () => {
      const slot = Number($('[data-celebration-slot]', panel).value);
      const at = new Date(Date.now() + Number($('[data-celebration-minutes]', panel).value) * 60000);
      const when = on ? [at.getMonth() + 1, at.getDate(), at.getHours(), at.getMinutes()] : [0, 0, 0, 0];
      const text = new TextEncoder().encode($('[data-celebration-text]', panel).value.slice(0, 15).padEnd(16, '\n'));
      const characters = [...text].flatMap((byte) => [0, byte === 0x0a ? 0 : byte]);
      return send(0x54, [slot, on ? 1 : 0, ...when, 1, ...characters], 0x54);
    });
  });

  // A 16x16 glyph per character: the 5x7 font at double size.
  const cell = (char) => {
    const columns = glyphColumns(char);
    const cells = new Array(16).fill(0);
    const left = Math.floor((16 - 2 * columns.length) / 2);
    columns.forEach((bits, x) => {
      let column = 0;

      for (let y = 0; y < GLYPH_HEIGHT; y++) {
        if (bits & (1 << y)) {
          column |= 3 << (2 * y + 1);
        }
      }

      cells[left + 2 * x] = column;
      cells[left + 2 * x + 1] = column;
    });
    return cells.flatMap((column) => [column & 0xff, column >> 8]);
  };

  // Black background. The text takes the colour 127 places further in the palette.
  const frame = (body) => [0xaa, (body.length + 3) & 0xff, (body.length + 3) >> 8, ...body];
  const background = (index, bytes) => [index & 0xff, index >> 8, bytes.length & 0xff, bytes.length >> 8, ...bytes];
  $('[data-marquee]', panel).onclick = action('Scrolling text', async () => {
    const text = [...$('[data-marquee-text]', panel).value].map((char) => (char.codePointAt(0) > 0xffff ? ' ' : char)).slice(0, 255);
    const units = text.flatMap((char) => [char.charCodeAt(0) & 0xff, char.charCodeAt(0) >> 8]);
    const speed = Math.min(30, Math.max(1, Number($('[data-marquee-speed]', panel).value)));
    const palette = [...new Array(127).fill([0, 0, 0]), ...new Array(129).fill(parseColor($('[data-marquee-color]', panel).value))].flat();
    const pixels = new Array(256).fill(0);
    const packets = [
      [0x6e, [0x01]],
      [0x86, [0x00, speed]],
      [0x6c, background(0, frame([0x43, 0x00, 0x00, 0x00, ...palette, ...pixels]))],
    ];

    for (let offset = 0; offset <= text.length; offset += 5) {
      const chars = text.slice(offset, offset + 5);
      const glyphs = chars.flatMap((char, i) => [...units.slice(2 * (offset + i), 2 * (offset + i) + 2), ...cell(char)]);
      packets.push([0x7c, [text.length, offset, chars.length, ...glyphs]]);
    }

    packets.push([0x86, [0x01, text.length, ...units]], [0x6c, background(1, frame([0x43, 0x00, 0x01, 0x00, ...pixels]))]);

    for (const [opcode, bytes] of packets) {
      await client().sendPacket(encodePacket(opcode, new Uint8Array(bytes)));
    }

    return `${text.length} characters in ${packets.length} packets`;
  });
};
