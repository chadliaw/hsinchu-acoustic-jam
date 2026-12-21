// 和弦進行循環播放：直接讀取目前曲目 .abc 裡的和弦，可選段落循環、伴奏型態與速度。
import { state } from './state.js';
import { extractChart, transposeChord, parseMeter, voicing } from './music.js';
import { Scheduler, atTime, pluck } from './audio.js';
import { playClick } from './metronome.js';
import { sectionColor } from './score.js';

const $ = id => document.getElementById(id);

// 伴奏型態：每一拍要彈什麼。bass: 'root' | 'fifth' | null；chord: 0 ~ 1 的力度；len: 和弦延音（拍）
const PATTERNS = {
  pompe: {
    label: 'La Pompe（吉普賽）',
    beat: b => (b % 2 === 0
      ? { bass: b === 0 ? 'root' : 'fifth', chord: 0.35, len: 0.35 }
      : { bass: null, chord: 0.8, len: 0.18 }),
  },
  strum: {
    label: 'Folk / Pop 刷扣',
    beat: b => ({ bass: b === 0 ? 'root' : b === 2 ? 'fifth' : null, chord: b % 2 ? 0.55 : 0.7, len: 0.8 }),
  },
  pad: {
    label: 'Ballad 長音',
    beat: (b, beats) => (b === 0 ? { bass: 'root', chord: 0.6, len: beats * 0.95 } : null),
  },
};

export function createChordLooper() {
  let chart = { bars: [], sections: [] };
  let meter = { beats: 4 };
  let loopStart = 0;
  let loopEnd = 0;
  let pendingEnd = false;   // 下一次點擊是設定循環終點
  let bpm = 120;
  let pattern = 'pompe';
  let countIn = true;
  let bar = 0;

  const scheduler = new Scheduler({
    onStep: (time, step) => {
      const ac = scheduler.ac;
      const beats = meter.beats;
      const countInSteps = countIn ? beats : 0;
      if (step < countInSteps) {
        playClick(ac, time, step === 0);
        atTime(ac, time, () => setStatus(`預備拍 ${step + 1} / ${beats}`));
        return 60 / bpm;
      }
      const s = step - countInSteps;
      const loopLen = loopEnd - loopStart + 1;
      const barIdx = loopStart + Math.floor(s / beats) % loopLen;
      const beat = s % beats;
      const { chords } = chart.bars[barIdx];
      if (chords.length) {
        const symbol = chords[Math.min(chords.length - 1, Math.floor(beat * chords.length / beats))];
        const v = voicing(symbol, state.keyShift);
        const p = PATTERNS[pattern].beat(beat, beats);
        if (v && p) {
          const spb = 60 / bpm;
          if (p.bass) pluck(ac, time, p.bass === 'root' ? v.bass : v.fifth, 1, spb * 0.9);
          v.notes.forEach((n, i) => pluck(ac, time + i * 0.012, n, p.chord, spb * p.len));
        }
      }
      if (beat === 0) atTime(ac, time, () => { bar = barIdx; highlight(); setStatus(''); });
      return 60 / bpm;
    },
  });

  function setStatus(text) { $('loop-status').textContent = text; }

  function loadSong() {
    stop();
    chart = extractChart(state.song.abc);
    meter = parseMeter(state.song.abc);
    loopStart = 0;
    loopEnd = Math.max(0, chart.bars.length - 1);
    pendingEnd = false;
    setBpm(state.song.bpm);
    render();
  }

  function render() {
    const flat = state.writtenPrefersFlat();
    const shift = state.visualShift;
    $('loop-song').textContent = `${state.song.title} ｜ ${meter.label ?? '4/4'} ｜ ${chart.bars.length} 小節`;

    // 段落快速選擇
    $('loop-sections').innerHTML = [
      `<button data-range="0-${chart.bars.length - 1}" class="px-3 py-1.5 rounded-xl text-xs font-bold bg-parchment hover:bg-wood/15 border border-espresso/10">整首</button>`,
      ...chart.sections.filter(s => s.label).map((s, i) =>
        `<button data-range="${s.start}-${s.start + s.length - 1}" class="px-3 py-1.5 rounded-xl text-xs font-bold ${sectionColor(i)} hover:opacity-90">${s.label}</button>`),
    ].join('');

    // 和弦格（一行 4 小節）
    const sectionIndex = new Map(chart.sections.map((s, i) => [s.start, { ...s, i }]));
    $('loop-grid').innerHTML = chart.bars.map((b, i) => {
      const inLoop = i >= loopStart && i <= loopEnd;
      const sec = sectionIndex.get(i);
      const label = sec && sec.label
        ? `<span class="absolute -top-2 left-2 px-1.5 rounded text-[10px] font-bold ${sectionColor(sec.i)}">${sec.label}</span>` : '';
      const chords = b.chords.map(c => transposeChord(c, shift, flat)).join(' · ') || '%';
      return `
        <button data-bar="${i}" class="loop-bar relative h-16 rounded-xl border text-sm font-bold transition-all ${
          inLoop ? 'bg-cream border-wood/40 text-espresso' : 'bg-parchment/40 border-espresso/10 text-espresso/35'
        }">
          ${label}
          <span class="absolute top-1 right-2 text-[10px] font-medium text-espresso/40">${i + 1}</span>
          ${chords}
        </button>`;
    }).join('');
    $('loop-range').textContent = pendingEnd
      ? `已選起點第 ${loopStart + 1} 小節，請點選終點小節`
      : `循環範圍：第 ${loopStart + 1} – ${loopEnd + 1} 小節`;
    highlight();
  }

  function highlight() {
    document.querySelectorAll('.loop-bar').forEach(el => {
      const on = scheduler.running && parseInt(el.dataset.bar, 10) === bar;
      el.classList.toggle('ring-4', on);
      el.classList.toggle('ring-forest/60', on);
      el.classList.toggle('scale-[1.03]', on);
    });
  }

  function setBpm(v) {
    bpm = Math.max(40, Math.min(240, parseInt(v, 10) || 120));
    $('loop-bpm').value = bpm;
    $('loop-bpm-value').textContent = bpm;
  }

  async function start() {
    if (!chart.bars.length) return;
    bar = loopStart;
    await scheduler.start();
    $('loop-toggle-text').textContent = '停止循環';
    $('loop-toggle').classList.replace('bg-wood', 'bg-forest');
  }

  function stop() {
    scheduler.stop();
    $('loop-toggle-text').textContent = '開始循環';
    $('loop-toggle').classList.replace('bg-forest', 'bg-wood');
    setStatus('');
    highlight();
  }

  function setRange(a, b) {
    loopStart = Math.min(a, b);
    loopEnd = Math.max(a, b);
    const running = scheduler.running;
    if (running) { stop(); start(); }
    render();
  }

  $('loop-grid').addEventListener('click', e => {
    const el = e.target.closest('[data-bar]');
    if (!el) return;
    const i = parseInt(el.dataset.bar, 10);
    if (pendingEnd) { pendingEnd = false; setRange(loopStart, i); }
    else { pendingEnd = true; loopStart = loopEnd = i; render(); }
  });
  $('loop-sections').addEventListener('click', e => {
    const el = e.target.closest('[data-range]');
    if (!el) return;
    const [a, b] = el.dataset.range.split('-').map(Number);
    pendingEnd = false;
    setRange(a, b);
  });
  $('loop-pattern').innerHTML = Object.entries(PATTERNS)
    .map(([k, p]) => `<option value="${k}">${p.label}</option>`).join('');
  $('loop-pattern').addEventListener('change', e => { pattern = e.target.value; });
  $('loop-bpm').addEventListener('input', e => setBpm(e.target.value));
  $('loop-countin').addEventListener('change', e => { countIn = e.target.checked; });
  $('loop-toggle').addEventListener('click', () => (scheduler.running ? stop() : start()));

  state.subscribe((_, patch) => {
    if ('songIndex' in patch) {
      loadSong();
      pattern = state.song.feel in PATTERNS ? state.song.feel : 'strum';
      $('loop-pattern').value = pattern;
    } else render();
  });

  pattern = state.song.feel in PATTERNS ? state.song.feel : 'strum';
  $('loop-pattern').value = pattern;
  loadSong();
  return { stop };
}
