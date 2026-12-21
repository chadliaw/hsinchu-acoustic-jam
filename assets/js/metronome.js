// 互動節拍器（Web Audio API + 前瞻式排程，長時間練習也不會飄拍）
import { Scheduler, atTime } from './audio.js';

const DOT_BASE = 'w-6 h-6 sm:w-8 sm:h-8 rounded-full border-2 transition-all duration-75';
const DOT_IDLE = i => `${DOT_BASE} ${i === 0 ? 'border-wood/40' : 'border-espresso/20'} bg-parchment`;
const DOT_ACCENT = `${DOT_BASE} border-wood bg-wood scale-125 shadow-md`;
const DOT_BEAT = `${DOT_BASE} border-forest bg-forest scale-110 shadow-sm`;
const TS_ON = 'ts-btn px-4 py-2 rounded-xl text-sm font-bold bg-forest text-cream transition-all';
const TS_OFF = 'ts-btn px-4 py-2 rounded-xl text-sm font-bold bg-parchment text-espresso/75 hover:bg-wood/15 transition-all';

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
    for (let i = 0; i < beats; i++) {
      const dot = document.createElement('div');
      dot.className = DOT_IDLE(i);
      box.appendChild(dot);
    }
  }

  function highlight(beat) {
    if (!scheduler.running) return;
    [...$('beat-indicators').children].forEach((dot, i) => {
      dot.className = i === beat ? (i === 0 ? DOT_ACCENT : DOT_BEAT) : DOT_IDLE(i);
    });
  }

  function setBpm(val) {
    bpm = Math.max(40, Math.min(220, parseInt(val, 10) || 120));
    $('bpm-value').textContent = bpm;
    $('bpm-slider').value = bpm;
  }

  function setBeats(n) {
    beats = n;
    document.querySelectorAll('.ts-btn').forEach(b => {
      b.className = parseInt(b.dataset.beats, 10) === n ? TS_ON : TS_OFF;
    });
    renderDots();
  }

  async function toggle() {
    const btn = $('metro-toggle');
    if (scheduler.running) {
      scheduler.stop();
      $('metro-toggle-text').textContent = '開始';
      btn.classList.replace('bg-forest', 'bg-wood');
      renderDots();
    } else {
      await scheduler.start();
      $('metro-toggle-text').textContent = '停止';
      btn.classList.replace('bg-wood', 'bg-forest');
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
