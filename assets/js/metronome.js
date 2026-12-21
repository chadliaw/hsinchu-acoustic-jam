// 互動節拍器（Web Audio API + 前瞻式排程，長時間練習也不會飄拍）
import { Scheduler, atTime } from './audio.js';
import { t } from './i18n.js';

export function playClick(ac, time, accent) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.connect(gain).connect(ac.destination);
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(accent ? 1046.5 : 783.99, time);
  gain.gain.setValueAtTime(accent ? 0.5 : 0.3, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
  osc.start(time);
  osc.stop(time + 0.07);
}

export function createMetronome() {
  const $ = id => document.getElementById(id);
  let bpm = 120;
  let beats = 4;

  const scheduler = new Scheduler({
    onStep: (time, step) => {
      const beat = step % beats;
      playClick(scheduler.ac, time, beat === 0);
      atTime(scheduler.ac, time, () => highlight(beat));
      return 60 / bpm;
    },
  });

  function renderDots() {
    const box = $('beat-indicators');
    box.innerHTML = '';
    for (let i = 0; i < beats; i++) box.appendChild(document.createElement('i'));
  }

  function highlight(beat) {
    if (!scheduler.running) return;
    [...$('beat-indicators').children].forEach((dot, i) => {
      dot.className = i === beat ? (i === 0 ? 'accent' : 'on') : '';
    });
  }

  function setBpm(val) {
    bpm = Math.max(40, Math.min(220, parseInt(val, 10) || 120));
    $('bpm-value').textContent = bpm;
    $('bpm-slider').value = bpm;
  }

  function setBeats(n) {
    beats = n;
    document.querySelectorAll('.ts-btn').forEach(b => b.classList.toggle('is-on', parseInt(b.dataset.beats, 10) === n));
    renderDots();
  }

  async function toggle() {
    const btn = $('metro-toggle');
    if (scheduler.running) {
      scheduler.stop();
      $('metro-toggle-text').textContent = t('tools.start');
      btn.classList.remove('is-live');
      renderDots();
    } else {
      await scheduler.start();
      $('metro-toggle-text').textContent = t('tools.stop');
      btn.classList.add('is-live');
    }
  }

  $('bpm-slider').addEventListener('input', e => setBpm(e.target.value));
  $('bpm-minus').addEventListener('click', () => setBpm(bpm - 2));
  $('bpm-plus').addEventListener('click', () => setBpm(bpm + 2));
  $('metro-toggle').addEventListener('click', toggle);
  document.querySelectorAll('.ts-btn').forEach(btn =>
    btn.addEventListener('click', () => setBeats(parseInt(btn.dataset.beats, 10)))
  );

  renderDots();
  return { setBpm, setBeats, stop: () => scheduler.running && toggle() };
}
