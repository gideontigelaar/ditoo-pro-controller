import {
  ALARM_SLOT_COUNT,
  AlarmDay,
  KeyboardLight,
  LightEffect,
  MAX_BRIGHTNESS,
  MAX_CLOCK_STYLE,
  MAX_LIGHT_EFFECT,
  MAX_VISUALIZER,
  MAX_VOLUME,
  StartupChannel,
  Weather,
  bytesToHex,
} from '../dist/index.js';
import { $, action, getClient, parseColor, slotOptions } from './shared.js';

export const title = 'Device';

const POWER_OFF = [
  ['30 min', 30],
  ['1 hr', 60],
  ['3 hr', 180],
  ['6 hr', 360],
  ['12 hr', 720],
  ['Never', 0],
];

// The last one is a deep orange the app doesn't offer.
const lightEffectOptions = [...Object.entries(LightEffect), ['Deep orange', MAX_LIGHT_EFFECT]]
  .map(([name, value]) => `<option value="${value}">${name}</option>`)
  .join('');

const WEATHER_NAMES = {
  Clear: 'Clear',
  FewClouds: 'Few clouds',
  ScatteredClouds: 'Scattered clouds',
  BrokenClouds: 'Broken clouds',
  ShowerRain: 'Shower rain',
  Rain: 'Rain',
  Thunderstorm: 'Thunderstorm',
  Snow: 'Snow',
  Mist: 'Mist',
};

const weatherOptions = Object.entries(Weather)
  .map(([key, icon]) => `<option value="${icon}">${WEATHER_NAMES[key]}</option>`)
  .join('');

const CHANNEL_NAMES = {
  Clock: 'Clock',
  Light: 'Light',
  Cloud: 'Cloud',
  Visualizer: 'Visualiser',
  Custom1: 'Custom 1',
  Custom2: 'Custom 2',
  Custom3: 'Custom 3',
  Marquee: 'Speaker text',
};

const channelOptions = Object.entries(StartupChannel)
  .map(([key, id]) => `<option value="${id}">${CHANNEL_NAMES[key]}</option>`)
  .join('');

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
        <div class="row"><button data-read>Read everything</button></div>
        <dl data-info></dl>
      </section>
      <section>
        <h3>Display</h3>
        <div class="row">
          <button data-show="Cloud">Cloud</button>
          <button data-show="Custom">Custom</button>
          <button data-show="Lyrics">Lyrics</button>
        </div>
        <div class="row">
          Clock style <input type="number" min="0" max="${MAX_CLOCK_STYLE}" value="0" data-clock-style />
          <input type="color" value="#ffffff" data-clock-color /> <button data-show-clock>Show</button>
        </div>
        <div class="row">
          <label><input type="checkbox" data-extra="weather" /> Weather</label>
          <label><input type="checkbox" data-extra="temperature" /> Temperature</label>
          <label><input type="checkbox" data-extra="date" /> Date</label>
        </div>
        <div class="row">
          Light <input type="color" value="#ffffff" data-light />
          <select data-light-effect>${lightEffectOptions}</select>
          <button data-show-light>Show</button>
        </div>
        <div class="row"><button data-screen-off>Screen off</button> Any Show turns it back on.</div>
        <div class="row">
          Visualiser <input type="number" min="0" max="${MAX_VISUALIZER}" value="0" data-visualizer /> <button data-show-visualizer>Show</button>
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
        <div class="row"><button data-play>Play</button><button data-pause>Pause</button></div>
        <div class="row"><button data-track="previous">Previous track</button><button data-track="next">Next track</button></div>
      </section>
    </div>
    <div>
      <section>
        <h3>Keyboard light</h3>
        <p>Steps only, there's no plain on or off.</p>
        <div class="row">
          <button data-keyboard="Previous">Previous effect</button>
          <button data-keyboard="Next">Next effect</button>
          <button data-keyboard="Toggle">On or off</button>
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
          Weather <input type="number" min="-128" max="127" value="21" data-celsius /> °C
          <select data-weather>${weatherOptions}</select>
          <button data-send-weather>Send</button>
        </div>
        <p>Shows on the clock with Weather on.</p>
      </section>
    </div>
    <div>
      <section>
        <h3>Settings</h3>
        <label class="row"><input type="checkbox" data-remember /> Remember power on volume</label>
        <label class="row">Notification sound <input type="range" min="0" max="100" data-notification-sound /></label>
        <label class="row">
          Auto power off
          <select data-power-off>${POWER_OFF.map(([label, minutes]) => `<option value="${minutes}">${label}</option>`).join('')}</select>
        </label>
      </section>
      <section>
        <h3>Channel settings</h3>
        <label class="row">
          Startup channel
          <select data-startup-channel>${channelOptions}</select>
        </label>
        <div class="row">
          Time on Custom every <input type="number" min="0" max="3600" value="0" data-periodic-time /> s
          <button data-set-periodic-time>Set</button>
        </div>
        <div class="row">
          Each design for <input type="number" min="1" max="3600" value="5" data-play-duration /> s
          <button data-set-play-duration>Set</button>
        </div>
        <p>0 turns the time off. Each design also sets how long the time stays.</p>
      </section>
      <section>
        <h3>Sleep</h3>
        <div class="row">
          <label>Minutes <input type="number" min="1" max="255" value="30" data-sleep-minutes /></label>
          <label>Volume <input type="number" min="0" max="100" value="50" data-sleep-volume /></label>
          <label>Sound <input type="number" min="0" max="255" value="1" data-sleep-sound /></label>
        </div>
        <div class="row">
          Light <input type="color" value="#ff8c00" data-sleep-color />
          <label>Brightness <input type="number" min="0" max="100" value="50" data-sleep-brightness /></label>
        </div>
        <div class="row"><button data-sleep="start">Start</button> <button data-sleep="stop">Stop</button></div>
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
        <div class="row">
          <label>Volume <input type="number" min="0" max="100" value="50" data-alarm-volume /></label>
          <label>Sound <input type="number" min="0" max="255" value="1" data-alarm-sound /></label>
        </div>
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
    const remember = await client().getRememberVolume();
    const powerOff = await client().getAutoPowerOff();
    const sound = await client().getNotificationSound();
    const channel = await client().getStartupChannel();
    const periodic = await client().getPeriodicTime();
    const playing = await client().getPlayStatus();

    $('[data-brightness]', panel).value = state.brightness;
    $('[data-volume]', panel).value = volume;
    $('[data-hour24]', panel).checked = hour24;
    panel.querySelector(`[data-unit][value="${unit}"]`).checked = true;
    $('[data-remember]', panel).checked = remember;
    $('[data-power-off]', panel).value = powerOff;
    $('[data-notification-sound]', panel).value = sound;
    $('[data-startup-channel]', panel).value = channel;
    $('[data-periodic-time]', panel).value = periodic;
    showInfo([
      ['Firmware', firmware.join(', ')],
      ['Display mode', state.mode],
      ['Brightness', state.brightness],
      ['Volume', `${volume} of ${MAX_VOLUME}`],
      ['Music', playing ? 'playing' : 'paused'],
      ['Clock', `${hour24 ? '24' : '12'}-hour, ${unit}`],
      ['Remember volume', remember ? 'on' : 'off'],
      ['Auto power off', powerOff ? `${powerOff} minutes` : 'never'],
      ['Notification sound', sound],
      ['Time on Custom', periodic ? `every ${periodic} s` : 'off'],
      ['Startup channel', CHANNEL_NAMES[Object.keys(StartupChannel).find((key) => StartupChannel[key] === channel)] ?? channel],
      ['State bytes', bytesToHex(state.data)],
    ]);
    return `firmware ${firmware.join(', ')}, brightness ${state.brightness}, volume ${volume}`;
  });

  const mode = async () => `the speaker reports mode ${(await client().getState()).mode}`;
  panel.querySelectorAll('[data-show]').forEach((button) => {
    const name = button.dataset.show;
    button.onclick = action(name, async () => {
      await client()[`show${name}`]();
      return mode();
    });
  });
  $('[data-show-clock]', panel).onclick = action('Clock', async () => {
    const extras = Object.fromEntries([...panel.querySelectorAll('[data-extra]')].map((box) => [box.dataset.extra, box.checked]));
    await client().showClock(Number($('[data-clock-style]', panel).value), parseColor($('[data-clock-color]', panel).value), extras);
    return mode();
  });
  $('[data-screen-off]', panel).onclick = action('Screen off', () => client().screenOff());
  $('[data-show-light]', panel).onclick = action('Light', async () => {
    await client().showLight(parseColor($('[data-light]', panel).value), undefined, Number($('[data-light-effect]', panel).value));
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

  $('[data-send-weather]', panel).onclick = action('Weather', async () => {
    const celsius = Number($('[data-celsius]', panel).value);
    const select = $('[data-weather]', panel);
    await client().setWeather(celsius, Number(select.value));
    return `${celsius} °C, ${select.selectedOptions[0].textContent}`;
  });

  $('[data-remember]', panel).onchange = action('Remember volume', async (event) => {
    await client().setRememberVolume(event.target.checked);
    return `the speaker reports ${(await client().getRememberVolume()) ? 'on' : 'off'}`;
  });
  $('[data-notification-sound]', panel).onchange = action('Notification sound', async (event) => {
    await client().setNotificationSound(Number(event.target.value));
    return `set ${event.target.value}, the speaker reports ${await client().getNotificationSound()}`;
  });
  $('[data-startup-channel]', panel).onchange = action('Startup channel', async (event) => {
    await client().setStartupChannel(Number(event.target.value));
    return `the speaker reports ${await client().getStartupChannel()}`;
  });
  $('[data-set-periodic-time]', panel).onclick = action('Time on Custom', async () => {
    await client().setPeriodicTime(Number($('[data-periodic-time]', panel).value));
    return `the speaker reports ${await client().getPeriodicTime()} s`;
  });
  $('[data-set-play-duration]', panel).onclick = action('Play duration', async () => {
    const seconds = Number($('[data-play-duration]', panel).value);
    await client().setPlayDuration(seconds);
    return `${seconds} s`;
  });
  $('[data-power-off]', panel).onchange = action('Auto power off', async (event) => {
    await client().setAutoPowerOff(Number(event.target.value));
    return `the speaker reports ${await client().getAutoPowerOff()} minutes`;
  });

  $('[data-sleep="start"]', panel).onclick = action('Sleep', async () => {
    const minutes = Number($('[data-sleep-minutes]', panel).value);
    await client().startSleep({
      minutes,
      volume: Number($('[data-sleep-volume]', panel).value),
      color: parseColor($('[data-sleep-color]', panel).value),
      brightness: Number($('[data-sleep-brightness]', panel).value),
      mode: Number($('[data-sleep-sound]', panel).value),
    });
    return `${minutes} min`;
  });
  $('[data-sleep="stop"]', panel).onclick = action('Sleep stop', () => client().stopSleep());

  const showAlarms = () => {
    $('[data-alarms]', panel).innerHTML = alarms
      .map((a) => `<li>${pad(a.hour)}:${pad(a.minute)} ${a.enabled ? 'on' : 'off'}, ${days(a.repeat)}, volume ${a.volume}, sound ${a.mode}</li>`)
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
    $('[data-alarm-sound]', panel).value = alarm.mode;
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
    const current = alarms[index] ?? { triggerMode: 1, fm: [0, 0] };
    await client().setAlarm({
      index,
      enabled: $('[data-enabled]', panel).checked,
      hour,
      minute,
      repeat,
      mode: Number($('[data-alarm-sound]', panel).value),
      triggerMode: current.triggerMode,
      fm: current.fm,
      volume: Number($('[data-alarm-volume]', panel).value),
    });
    alarms = await client().getAlarms();
    showAlarms();
    return `slot ${index} at ${pad(hour)}:${pad(minute)}, ${days(repeat)}`;
  });
};
