// 和弦進行循環播放：直接讀取目前曲目 .abc 裡的和弦，可選段落循環、伴奏型態與速度。
import { state } from './state.js';
import { extractChart, playOrder, transposeChord, parseMeter, voicing } from './music.js';
import { Scheduler, atTime, pluck } from './audio.js';
import { playClick } from './metronome.js';
import { rehearsal } from './score.js';
import { t, esc } from './i18n.js';

const $ = id => document.getElementById(id);

// 伴奏型態：每一拍要彈什麼。bass: 'root' | 'fifth' | null；chord: 0 ~ 1 的力度；len: 和弦延音（拍）
const PATTERNS = {
  pompe: {
    label: 'looper.pompe',
    beat: b => (b % 2 === 0
      ? { bass: b === 0 ? 'root' : 'fifth', chord: 0.35, len: 0.35 }
      : { bass: null, chord: 0.8, len: 0.18 }),
  },
  strum: {
    label: 'looper.strum',
    beat: b => ({ bass: b === 0 ? 'root' : b === 2 ? 'fifth' : null, chord: b % 2 ? 0.55 : 0.7, len: 0.8 }),
  },
  pad: {
    label: 'looper.pad',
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
  let seq = [];            // 循環範圍內的實際演奏順序（反覆、1／2 房展開後的小節索引）

  const scheduler = new Scheduler({
    onStep: (time, step) => {
      const ac = scheduler.ac;
      const beats = meter.beats;
      const countInSteps = countIn ? beats : 0;
      if (step < countInSteps) {
        playClick(ac, time, step === 0);
        atTime(ac, time, () => setStatus(t('looper.counting', { n: step + 1, total: beats })));
        return 60 / bpm;
      }
      const s = step - countInSteps;
      const barIdx = seq[Math.floor(s / beats) % seq.length];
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
    $('loop-song').textContent = `${state.song.title} · ${meter.label ?? '4/4'} · ${chart.order.length !== chart.bars.length
      ? t('common.barsPlayed', { n: chart.bars.length, played: chart.order.length })
      : t('common.bars', { n: chart.bars.length })}`;

    // 段落快速選擇
    const whole = loopStart === 0 && loopEnd === chart.bars.length - 1;
    $('loop-sections').innerHTML = [
      `<button data-range="0-${chart.bars.length - 1}" class="btn sm ${whole ? 'is-on' : ''}">${t('looper.whole')}</button>`,
      ...chart.sections.filter(s => s.label).map(s => {
        const on = loopStart === s.start && loopEnd === s.start + s.length - 1;
        return `<button data-range="${s.start}-${s.start + s.length - 1}" class="btn sm ${on ? 'is-on' : ''}">${esc(s.label)}</button>`;
      }),
    ].join('');

    // 和弦格（一行 4 小節，像 Real Book）：一格就是譜上的一小節，畫出反覆記號與 1．2．房
    const sectionAt = new Map(chart.sections.map(s => [s.start, s]));
    $('loop-grid').innerHTML = chart.bars.map((b, i) => {
      const inLoop = i >= loopStart && i <= loopEnd;
      const sec = sectionAt.get(i);
      const chords = b.chords.map(c => esc(transposeChord(c, shift, flat))).join('&ensp;') || '%';
      const prev = chart.bars[i - 1];
      const endingStart = b.ending && !(prev?.ending === b.ending && !prev.repeatEnd);
      const ending = b.ending
        ? `<span class="ending ${endingStart ? 'first' : ''} ${sec?.label ? 'shift' : ''}">${endingStart ? `${b.ending}.` : ''}</span>` : '';
      const cls = ['loop-bar', inLoop ? '' : 'out', b.repeatStart ? 'rs' : '', b.repeatEnd ? 're' : ''].filter(Boolean).join(' ');
      return `
        <button data-bar="${i}" class="${cls}">
          ${sec?.label ? rehearsal(sec.label) : ''}${ending}<span class="n">${i + 1}</span>${chords}
        </button>`;
    }).join('');
    $('loop-range').textContent = pendingEnd
      ? t('looper.pickEnd', { start: loopStart + 1 })
      : t('looper.range', { start: loopStart + 1, end: loopEnd + 1 });
    highlight();
  }

  function highlight() {
    document.querySelectorAll('.loop-bar').forEach(el => {
      el.classList.toggle('now', scheduler.running && parseInt(el.dataset.bar, 10) === bar);
    });
  }

  function setBpm(v) {
    bpm = Math.max(40, Math.min(240, parseInt(v, 10) || 120));
    $('loop-bpm').value = bpm;
    $('loop-bpm-value').textContent = bpm;
  }

  async function start() {
    if (!chart.bars.length) return;
    seq = playOrder(chart, loopStart, loopEnd);
    bar = seq[0];
    await scheduler.start();
    $('loop-toggle-text').textContent = t('looper.stop');
    $('loop-toggle').classList.add('is-live');
  }

  function stop() {
    scheduler.stop();
    $('loop-toggle-text').textContent = t('looper.start');
    $('loop-toggle').classList.remove('is-live');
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
    .map(([k, p]) => `<option value="${k}">${t(p.label)}</option>`).join('');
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
