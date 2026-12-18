import { ALARM_SLOT_COUNT, AlarmDay, KeyboardLight, LANGUAGES, MAX_BRIGHTNESS, MAX_CLOCK_STYLE, MAX_VOLUME, bytesToHex } from '../dist/index.js';
import { $, action, getClient, parseColor, slotOptions } from './shared.js';

export const title = 'Device';

const POWER_OFF = [
  ['30 min', 30],
  ['1 hr', 60],
  ['3 hr', 180],
  ['6 hr', 360],
  ['12 hr', 720],
];

const pad = (n) => String(n).padStart(2, '0');
const days = (repeat) =>
  Object.entries(AlarmDay)
    .filter(([, bit]) => repeat & bit)
    .map(([day]) => day.slice(0, 2))
    .join(' ') || 'once';

export const mount = (panel) => {
  const dayBoxes = Object.keys(AlarmDay)
    .map((day) => `<label><input type="checkbox" data-day="${day}" /> ${day.slice(0, 3)}</label>`)
    .join(' ');

  panel.innerHTML = `
    <div>
      <section>
        <h3>About</h3>
        <div class="row"><button data-read>Read everything</button> <button data-reset>Reset all settings</button></div>
        <dl data-info></dl>
      </section>
      <section>
        <h3>Display</h3>
        <div class="row">
          <button data-show="Cloud">Cloud</button>
          <button data-show="Custom">Custom</button>
        </div>
        <div class="row">
          Clock style <input type="number" min="0" max="${MAX_CLOCK_STYLE}" value="0" data-clock-style />
          <input type="color" value="#ffffff" data-clock-color /> <button data-show-clock>Show</button>
        </div>
        <div class="row">Light <input type="color" value="#ffffff" data-light /> <button data-show-light>Show</button></div>
        <div class="row"><button data-screen-off>Screen off</button> Any Show turns it back on.</div>
        <div class="row">
          Visualiser <input type="number" min="0" max="11" value="0" data-visualizer /> <button data-show-visualizer>Show</button>
        </div>
        <div class="row">
          Custom slot <select data-custom-slot>${slotOptions}</select>
          <button data-show-slot>Show</button>
          <button data-clear-slot>Clear</button>
        </div>
      </section>
      <section>
        <h3>Sound and light</h3>
        <label class="row">Brightness <input type="range" min="0" max="${MAX_BRIGHTNESS}" data-brightness /></label>
        <label class="row">Volume <input type="range" min="0" max="${MAX_VOLUME}" data-volume /></label>
        <div class="row"><button data-play>Play SD card</button><button data-pause>Pause</button></div>
        <div class="row"><button data-track="previous">Previous track</button><button data-track="next">Next track</button></div>
      </section>
    </div>
    <div>
      <section>
        <h3>Keyboard light</h3>
        <p>Steps only, there's no plain on or off.</p>
        <div class="row">
          <button data-keyboard="Previous">Previous effect (00)</button>
          <button data-keyboard="Next">Next effect (01)</button>
          <button data-keyboard="Toggle">On or off (02)</button>
        </div>
      </section>
      <section>
        <h3>Clock</h3>
        <div class="row"><button data-sync>Sync the time</button></div>
        <label class="row"><input type="checkbox" data-hour24 /> 24-hour format</label>
        <div class="row">
          Temperature
          <label><input type="radio" name="unit" value="celsius" data-unit /> °C</label>
          <label><input type="radio" name="unit" value="fahrenheit" data-unit /> °F</label>
        </div>
        <div class="row">
          Clock face <input type="number" min="0" max="65535" data-face />
          <button data-set-face>Set</button>
          <button data-face-step="-1">Previous</button>
          <button data-face-step="1">Next</button>
        </div>
        <div class="row">
          Language <select data-language>${LANGUAGES.map((code) => `<option>${code}</option>`).join('')}</select>
          <button data-set-language>Set</button>
        </div>
      </section>
    </div>
    <div>
      <section>
        <h3>App settings</h3>
        <label class="row"><input type="checkbox" data-remember /> Remember power on volume</label>
        <label class="row"><input type="checkbox" data-reconnect /> Bluetooth auto reconnect</label>
        <label class="row">
          Auto power off
          <select data-power-off>${POWER_OFF.map(([label, minutes]) => `<option value="${minutes}">${label}</option>`).join('')}</select>
        </label>
      </section>
      <section>
        <h3>Alarms</h3>
        <div class="row"><button data-read-alarms>Read alarms</button></div>
        <ol data-alarms start="0"></ol>
        <div class="row">
          Slot <select data-slot>${[...Array(ALARM_SLOT_COUNT).keys()].map((i) => `<option>${i}</option>`).join('')}</select>
          <input type="time" value="07:30" data-time />
          <label><input type="checkbox" data-enabled checked /> On</label>
        </div>
        <div class="row">${dayBoxes}</div>
        <label class="row">Volume <input type="number" min="0" max="100" value="50" data-alarm-volume /></label>
        <div class="row"><button data-save-alarm>Save slot</button></div>
      </section>
    </div>
  `;

  const client = () => getClient();
  let alarms = [];

  const showInfo = (entries) => {
    $('[data-info]', panel).innerHTML = entries.map(([name, value]) => `<dt>${name}</dt><dd>${value}</dd>`).join('');
  };

  $('[data-read]', panel).onclick = action('Read everything', async () => {
    const firmware = await client().getFirmware();
    const state = await client().getState();
    const volume = await client().getVolume();
    const hour24 = await client().getHour24();
    const unit = await client().getTemperatureUnit();
    const face = await client().getClockFace();
    const remember = await client().getRememberVolume();
    const reconnect = await client().getAutoReconnect();
    const powerOff = await client().getAutoPowerOff();
    const sd = await client().getSdStatus();

    $('[data-brightness]', panel).value = state.brightness;
    $('[data-volume]', panel).value = volume;
    $('[data-hour24]', panel).checked = hour24;
    panel.querySelector(`[data-unit][value="${unit}"]`).checked = true;
    $('[data-face]', panel).value = face;
    $('[data-remember]', panel).checked = remember;
    $('[data-reconnect]', panel).checked = reconnect;
    $('[data-power-off]', panel).value = powerOff;
    showInfo([
      ['Firmware', firmware.join(', ')],
      ['Display mode', state.mode],
      ['Brightness', state.brightness],
      ['Volume', `${volume} of ${MAX_VOLUME}`],
      ['Clock', `${hour24 ? '24' : '12'}-hour, ${unit}, face ${face}`],
      ['Remember volume', remember ? 'on' : 'off'],
      ['Auto reconnect', reconnect ? 'on' : 'off'],
      ['Auto power off', `${powerOff} minutes`],
      ['SD status', bytesToHex(sd)],
      ['State bytes', bytesToHex(state.data)],
    ]);
    return `firmware ${firmware.join(', ')}, brightness ${state.brightness}, volume ${volume}`;
  });

  const reset = action('Reset all settings', () => client().resetSettings());
  $('[data-reset]', panel).onclick = (event) => {
    if (confirm('Reset all settings on the speaker? This may also clear alarms, slots and the clock face.')) {
      reset(event);
    }
  };

  const mode = async () => `the speaker reports mode ${(await client().getState()).mode}`;
  panel.querySelectorAll('[data-show]').forEach((button) => {
    const name = button.dataset.show;
    button.onclick = action(name, async () => {
      await client()[`show${name}`]();
      return mode();
    });
  });
  $('[data-show-clock]', panel).onclick = action('Clock', async () => {
    await client().showClock(Number($('[data-clock-style]', panel).value), parseColor($('[data-clock-color]', panel).value));
    return mode();
  });
  $('[data-screen-off]', panel).onclick = action('Screen off', () => client().screenOff());
  $('[data-show-light]', panel).onclick = action('Light', async () => {
    await client().showLight(parseColor($('[data-light]', panel).value));
    return mode();
  });
  $('[data-show-visualizer]', panel).onclick = action('Visualiser', async () => {
    await client().showVisualizer(Number($('[data-visualizer]', panel).value));
    return mode();
  });

  const customSlot = () => Number($('[data-custom-slot]', panel).value);
  $('[data-show-slot]', panel).onclick = action('Custom slot', async () => {
    await client().showSlot(customSlot());
    return mode();
  });
  $('[data-clear-slot]', panel).onclick = action('Clear slot', () => client().clearSlot(customSlot()));

  $('[data-brightness]', panel).onchange = action('Brightness', async (event) => {
    await client().setBrightness(Number(event.target.value));
    return `set ${event.target.value}, the speaker reports ${(await client().getState()).brightness}`;
  });
  $('[data-volume]', panel).onchange = action('Volume', async (event) => {
    await client().setVolume(Number(event.target.value));
    return `set ${event.target.value}, the speaker reports ${await client().getVolume()}`;
  });
  $('[data-play]', panel).onclick = action('Play', () => client().setPlayStatus(true));
  $('[data-pause]', panel).onclick = action('Pause', () => client().setPlayStatus(false));
  panel.querySelectorAll('[data-track]').forEach((button) => {
    const next = button.dataset.track === 'next';
    button.onclick = action(`${next ? 'Next' : 'Previous'} track`, () => (next ? client().nextTrack() : client().previousTrack()));
  });

  panel.querySelectorAll('[data-keyboard]').forEach((button) => {
    const name = button.dataset.keyboard;
    button.onclick = action(`Keyboard light ${name}`, () => client().setKeyboardLight(KeyboardLight[name]));
  });

  $('[data-sync]', panel).onclick = action('Sync the time', async () => {
    const now = new Date();
    await client().setDateTime(now);
    return now.toLocaleString();
  });
  $('[data-hour24]', panel).onchange = action('24-hour format', async (event) => {
    await client().setHour24(event.target.checked);
    return `the speaker reports ${(await client().getHour24()) ? 'on' : 'off'}`;
  });
  panel.querySelectorAll('[data-unit]').forEach((radio) => {
    radio.onchange = action('Temperature unit', async () => {
      await client().setTemperatureUnit(radio.value);
      return `the speaker reports ${await client().getTemperatureUnit()}`;
    });
  });
  const setFace = async (face) => {
    await client().setClockFace(face);
    const reported = await client().getClockFace();
    $('[data-face]', panel).value = reported;
    return `set ${face}, the speaker reports ${reported}`;
  };
  $('[data-set-face]', panel).onclick = action('Clock face', () => setFace(Number($('[data-face]', panel).value)));
  panel.querySelectorAll('[data-face-step]').forEach((button) => {
    button.onclick = action('Clock face', async () => {
      const current = $('[data-face]', panel).value === '' ? await client().getClockFace() : Number($('[data-face]', panel).value);
      return setFace(Math.max(0, current + Number(button.dataset.faceStep)));
    });
  });
  $('[data-set-language]', panel).onclick = action('Language', () => client().setLanguage($('[data-language]', panel).value));

  $('[data-remember]', panel).onchange = action('Remember volume', async (event) => {
    await client().setRememberVolume(event.target.checked);
    return `the speaker reports ${(await client().getRememberVolume()) ? 'on' : 'off'}`;
  });
  $('[data-reconnect]', panel).onchange = action('Auto reconnect', async (event) => {
    await client().setAutoReconnect(event.target.checked);
    return `the speaker reports ${(await client().getAutoReconnect()) ? 'on' : 'off'}`;
  });
  $('[data-power-off]', panel).onchange = action('Auto power off', async (event) => {
    await client().setAutoPowerOff(Number(event.target.value));
    return `the speaker reports ${await client().getAutoPowerOff()} minutes`;
  });

  const showAlarms = () => {
    $('[data-alarms]', panel).innerHTML = alarms
      .map((a) => `<li>${pad(a.hour)}:${pad(a.minute)} ${a.enabled ? 'on' : 'off'}, ${days(a.repeat)}, volume ${a.volume}</li>`)
      .join('');
  };
  const fillSlot = () => {
    const alarm = alarms[Number($('[data-slot]', panel).value)];

    if (!alarm) {
      return;
    }

    $('[data-time]', panel).value = `${pad(alarm.hour)}:${pad(alarm.minute)}`;
    $('[data-enabled]', panel).checked = alarm.enabled;
    $('[data-alarm-volume]', panel).value = alarm.volume;
    panel.querySelectorAll('[data-day]').forEach((box) => (box.checked = Boolean(alarm.repeat & AlarmDay[box.dataset.day])));
  };
  $('[data-slot]', panel).onchange = fillSlot;

  $('[data-read-alarms]', panel).onclick = action('Alarms', async () => {
    alarms = await client().getAlarms();
    showAlarms();
    fillSlot();
    return `${alarms.length} slots`;
  });
  $('[data-save-alarm]', panel).onclick = action('Save alarm', async () => {
    const index = Number($('[data-slot]', panel).value);
    const [hour, minute] = $('[data-time]', panel).value.split(':').map(Number);
    const repeat = [...panel.querySelectorAll('[data-day]:checked')].reduce((sum, box) => sum + AlarmDay[box.dataset.day], 0);
    // Writing replaces the whole slot, so keep the rest.
    const current = alarms[index] ?? { mode: 0, triggerMode: 0, fm: [0, 0] };
    await client().setAlarm({
      index,
      enabled: $('[data-enabled]', panel).checked,
      hour,
      minute,
      repeat,
      mode: current.mode,
      triggerMode: current.triggerMode,
      fm: current.fm,
      volume: Number($('[data-alarm-volume]', panel).value),
    });
    alarms = await client().getAlarms();
    showAlarms();
    return `slot ${index} at ${pad(hour)}:${pad(minute)}, ${days(repeat)}`;
  });
};
