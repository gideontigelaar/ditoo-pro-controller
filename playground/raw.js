import { bytesToHex, encodePacket, hexToBytes } from '../dist/index.js';
import { $, action, getClient, log, onClientChange } from './shared.js';

export const title = 'Raw';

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
  `;

  $('[data-send]', panel).onclick = action('Raw', async () => {
    const opcode = parseByte($('[data-opcode]', panel).value);
    const packet = encodePacket(opcode, hexToBytes($('[data-payload]', panel).value));

    if (!$('[data-wait]', panel).checked) {
      await getClient().sendPacket(packet);
      return `sent ${bytesToHex(packet)}`;
    }

    const replyText = $('[data-reply]', panel).value;
    const prefix = hexToBytes($('[data-prefix]', panel).value);
    const reply = await getClient().exchange(packet, replyText ? parseByte(replyText) : opcode, { prefix, timeoutMs: 3000 });
    return `${reply.ack ? 'accepted' : `rejected (${reply.ackByte})`}, data ${bytesToHex(reply.data) || 'none'}`;
  });

  let unsubscribe;
  const watch = () => {
    unsubscribe?.();
    unsubscribe = undefined;

    if ($('[data-unsolicited]', panel).checked && getClient()) {
      unsubscribe = getClient().onResponse((reply) => {
        log(`Speaker sent ${reply.originalCommand.toString(16)}: ${bytesToHex(reply.data) || 'no data'}`);
      });
    }
  };
  $('[data-unsolicited]', panel).onchange = watch;
  onClientChange(watch);
};
