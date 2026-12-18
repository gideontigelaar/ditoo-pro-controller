import { DitooClient, WebBluetoothTransport, getKnownDitooDevices, requestDitooDevice } from '../dist/index.js';
import * as device from './device.js';
import * as experiments from './experiments.js';
import * as images from './images.js';
import * as paint from './paint.js';
import * as screen from './screen.js';
import { $, abortUpload, getClient, log, setClient, since } from './shared.js';
import * as text from './text.js';
import * as tools from './tools.js';

const PANELS = [device, screen, paint, images, text, tools, experiments];

let speaker;
let leaving = false;
let connecting = false;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const status = (text) => {
  $('#status').textContent = text;
};

const showTab = (index) => {
  document.querySelectorAll('nav button').forEach((tab, i) => tab.setAttribute('aria-selected', String(i === index)));
  document.querySelectorAll('main .panel').forEach((panel, i) => (panel.hidden = i !== index));
};

const connect = async (choose = false) => {
  // Clicking again while it connects would start a second link.
  if (connecting) {
    return;
  }

  connecting = true;

  try {
    if (!speaker || choose) {
      speaker = await requestDitooDevice();
    }

    const previous = getClient();

    if (previous?.connected) {
      leaving = true;
      await previous.disconnect();
    }

    previous?.dispose();
    const chunkSize = Number($('#chunk-size').value);
    const writeWithoutResponse = $('#no-response').checked;
    const syncClockOnConnect = $('#sync-clock').checked;
    const client = new DitooClient(new WebBluetoothTransport(speaker, { chunkSize, writeWithoutResponse, syncClockOnConnect }));
    client.onDisconnect(() => linkClosed(client));
    setClient(client);

    status('Connecting…');
    const started = performance.now();

    try {
      await client.connect();
    } catch {
      // The first try right after a disconnect often fails.
      await sleep(1000);
      await client.connect();
    }

    status(`Connected to ${speaker.name ?? 'speaker'}`);
    const how = `${chunkSize} bytes at a time${writeWithoutResponse ? ', without responses' : ''}`;
    log(`Connected to ${speaker.name ?? 'speaker'} in ${since(started)}, writing ${how}`, 'ok');

    if (syncClockOnConnect) {
      log(`Synced the clock to ${new Date().toLocaleString()}`);
    }
  } catch (error) {
    status('Not connected');
    log(`Connect: ${error.message}`, 'error');
  } finally {
    connecting = false;
  }
};

const linkClosed = (client) => {
  status('Not connected');

  if (leaving || client !== getClient()) {
    leaving = false;
    log('Disconnected');
    return;
  }

  log('The link dropped', 'error');

  if ($('#auto-reconnect').checked) {
    reconnect(client);
  }
};

// Retry with longer waits.
const reconnect = async (client) => {
  for (const seconds of [1, 2, 4, 8]) {
    log(`Reconnecting in ${seconds} s`);
    await sleep(seconds * 1000);

    if (client !== getClient() || client.connected) {
      return;
    }

    try {
      await client.connect();
      status(`Connected to ${speaker.name ?? 'speaker'}`);
      log('Reconnected', 'ok');
      return;
    } catch (error) {
      log(`Reconnect failed: ${error.message}`, 'error');
    }
  }

  log('Gave up reconnecting. Click Connect to try again.', 'error');
};

PANELS.forEach((panel, index) => {
  const tab = document.createElement('button');
  tab.textContent = panel.title;
  tab.onclick = () => showTab(index);
  $('#tabs').append(tab);

  const section = document.createElement('div');
  section.className = 'panel';
  $('#panels').append(section);
  panel.mount(section);
});
showTab(0);

$('#connect').onclick = () => connect();
$('#choose').onclick = () => connect(true);
$('#disconnect').onclick = async () => {
  leaving = true;
  await getClient()?.disconnect();
};
$('#abort').onclick = abortUpload;
$('#no-response').onchange = $('#chunk-size').onchange = () => {
  if (getClient()?.connected) {
    log('The new write settings apply after reconnecting');
  }
};
$('#clear-log').onclick = () => $('#log').replaceChildren();
$('#copy-log').onclick = async () => {
  const lines = [...document.querySelectorAll('#log li')].map((entry) => entry.textContent).reverse();

  try {
    await navigator.clipboard.writeText(lines.join('\n'));
    log('Copied the log');
  } catch (error) {
    log(`Copy: ${error.message}`, 'error');
  }
};

if (!navigator.bluetooth) {
  log('Web Bluetooth is not available here. Use Chrome or Edge, on localhost or https.', 'error');
} else {
  getKnownDitooDevices()
    .then(([known]) => {
      if (known) {
        speaker = known;
        log(`Known speaker: ${known.name}. Connect skips the chooser.`);
      }
    })
    .catch(() => undefined);
}
