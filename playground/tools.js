import { MAX_SCORE, Stopwatch } from '../dist/index.js';
import { $, action, getClient } from './shared.js';

export const title = 'Tools';

export const mount = (panel) => {
  panel.innerHTML = `
    <section>
      <h3>Stopwatch</h3>
      <div class="row">
        <button data-stopwatch="Start">Start</button>
        <button data-stopwatch="Pause">Pause</button>
        <button data-stopwatch="Reset">Reset</button>
      </div>
    </section>
    <section>
      <h3>Scoreboard</h3>
      <div class="row">
        Red <input type="number" min="0" max="${MAX_SCORE}" value="0" data-red />
        Blue <input type="number" min="0" max="${MAX_SCORE}" value="0" data-blue />
      </div>
      <div class="row">
        <button data-point="red">Red +1</button>
        <button data-point="blue">Blue +1</button>
        <button data-score="on">Show</button>
        <button data-score="off">Off</button>
      </div>
    </section>
    <section>
      <h3>Countdown</h3>
      <div class="row">
        <input type="number" min="0" max="59" value="1" data-minutes /> min
        <input type="number" min="0" max="59" value="0" data-seconds /> s
      </div>
      <div class="row"><button data-countdown="on">Start</button> <button data-countdown="off">Stop</button></div>
    </section>
    <section>
      <h3>Noise meter</h3>
      <div class="row"><button data-noise="on">On</button> <button data-noise="off">Off</button></div>
    </section>
  `;

  const client = () => getClient();
  const value = (selector) => Number($(selector, panel).value);

  panel.querySelectorAll('[data-stopwatch]').forEach((button) => {
    const name = button.dataset.stopwatch;
    button.onclick = action(`Stopwatch ${name}`, () => client().setStopwatch(Stopwatch[name]));
  });

  const sendScore = (on) => client().setScoreboard(value('[data-red]'), value('[data-blue]'), on);
  panel.querySelectorAll('[data-point]').forEach((button) => {
    button.onclick = action('Scoreboard', async () => {
      const input = $(`[data-${button.dataset.point}]`, panel);
      input.value = Math.min(MAX_SCORE, Number(input.value) + 1);
      await sendScore(true);
      return `${value('[data-red]')} to ${value('[data-blue]')}`;
    });
  });
  panel.querySelectorAll('[data-score]').forEach((button) => {
    button.onclick = action(`Scoreboard ${button.dataset.score}`, () => sendScore(button.dataset.score === 'on'));
  });

  panel.querySelectorAll('[data-countdown]').forEach((button) => {
    const on = button.dataset.countdown === 'on';
    button.onclick = action(`Countdown ${on ? 'start' : 'stop'}`, () => client().setCountdown(value('[data-minutes]'), value('[data-seconds]'), on));
  });

  panel.querySelectorAll('[data-noise]').forEach((button) => {
    button.onclick = action(`Noise meter ${button.dataset.noise}`, () => client().setNoiseMeter(button.dataset.noise === 'on'));
  });
};
