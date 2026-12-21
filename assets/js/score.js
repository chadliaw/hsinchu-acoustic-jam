// 互動樂譜：曲目切換、樂器記譜移調、音樂會調升降、ABCjs 渲染與試聽（含播放游標）
import { state, INSTRUMENTS } from './state.js';
import { extractChart } from './music.js';
import { getAudioContext } from './audio.js';
import { showToast } from './ui.js';

const $ = id => document.getElementById(id);
const SECTION_COLORS = ['bg-forest text-cream', 'bg-wood text-cream', 'bg-forest-light text-cream', 'bg-wood-dark text-cream'];

let synth = null;
let timer = null;
let playing = false;

export function sectionColor(i) {
  return SECTION_COLORS[i % SECTION_COLORS.length];
}

function renderTabs() {
  $('song-tabs').innerHTML = state.songs.map((song, idx) => {
    const active = idx === state.songIndex;
    return `
      <button data-song="${idx}" class="flex-shrink-0 px-4 py-2.5 rounded-2xl text-sm font-semibold transition-all border ${
        active ? 'bg-wood text-cream border-wood shadow-sm' : 'bg-cream text-espresso/75 border-espresso/15 hover:bg-parchment'
      }">
        ${song.genre ? `<span class="mr-1.5 opacity-80 text-xs">[${song.genre}]</span>` : ''}${song.preview ? '👀 ' : ''}${song.title}
      </button>`;
  }).join('');
}

function renderInfo() {
  const song = state.song;
  const chart = extractChart(song.abc);
  $('song-title').textContent = song.title;
  $('song-subtitle').textContent = [`原調：${song.originalKey}`, song.subtitle].filter(Boolean).join(' ｜ ');
  $('song-genre').textContent = song.genre;
  $('song-genre').classList.toggle('hidden', !song.genre);
  $('song-form').textContent = `${chart.bars.length}-Bar Form`;
  $('song-bpm-badge').textContent = `建議 ${song.bpm} BPM`;
  $('song-comping-tip').textContent = song.compingTip;
  $('song-solo-tip').textContent = song.soloTip;
  $('song-tips').classList.toggle('hidden', !song.compingTip && !song.soloTip);
  const src = $('song-source');
  if (src) {
    src.classList.toggle('hidden', !song.file);
    if (song.file) { src.href = song.file; src.textContent = `⬇ 下載原始譜檔（${song.file.split('.').pop().toUpperCase()}）`; }
  }

  const ref = $('song-reference');
  ref.classList.toggle('hidden', !song.reference);
  if (song.reference) ref.href = song.reference;

  // 段落地圖（Form Map）
  $('form-map').innerHTML = chart.sections.map((s, i) => `
    <div class="flex-1 min-w-[3.5rem] rounded-xl px-2 py-1.5 text-center ${sectionColor(i)}" style="flex-grow:${s.length}">
      <div class="text-xs font-bold truncate">${s.label || '—'}</div>
      <div class="text-[10px] opacity-80">${s.length} 小節</div>
    </div>`).join('');

  // 移調控制狀態
  $('transpose-display').textContent = state.keyShift > 0 ? `+${state.keyShift}` : `${state.keyShift}`;
  document.querySelectorAll('.instrument-btn').forEach(btn => {
    const on = btn.dataset.instrument === state.instrument;
    btn.className = `instrument-btn px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
      on ? 'bg-forest text-cream' : 'text-espresso/75 hover:bg-parchment'
    }`;
  });
  const inst = INSTRUMENTS[state.instrument];
  $('key-summary').innerHTML = state.instrument === 'c'
    ? `目前調性：<strong>${state.concertKeyName()}</strong>`
    : `實際發聲：<strong>${state.concertKeyName()}</strong> ｜ ${inst.label} 樂器譜面：<strong>${state.writtenKeyName()}</strong>
       <span class="text-espresso/50">（${inst.hint}）</span>`;
}

function renderScore() {
  if (typeof ABCJS === 'undefined') {
    $('paper').innerHTML = '<p class="text-sm text-espresso/60 py-8">樂譜渲染引擎（ABCjs）載入中或網路連線受限。</p>';
    return null;
  }
  return ABCJS.renderAbc('paper', state.song.abc, {
    responsive: 'resize',
    visualTranspose: state.visualShift,
    add_classes: true,
    paddingtop: 10, paddingbottom: 10, paddingleft: 10, paddingright: 10,
  })[0];
}

function render() {
  renderTabs();
  renderInfo();
  renderScore();
}

function clearCursor() {
  document.querySelectorAll('#paper .abcjs-playing').forEach(el => el.classList.remove('abcjs-playing'));
}

function setPlayingUi(on) {
  $('play-text').textContent = on ? '停止試聽' : '試聽旋律';
  $('play-icon').innerHTML = on ? '<rect x="6" y="6" width="12" height="12" rx="1"/>' : '<path d="M8 5v14l11-7z"/>';
  $('audio-status').classList.toggle('hidden', !on);
}

export function stopPlayback() {
  try { synth?.stop(); } catch (e) { /* 已停止 */ }
  timer?.stop();
  synth = null;
  timer = null;
  playing = false;
  clearCursor();
  setPlayingUi(false);
}

async function togglePlayback() {
  if (playing) return stopPlayback();
  if (typeof ABCJS === 'undefined' || !ABCJS.synth?.supportsAudio()) {
    showToast('您目前的瀏覽器環境不支援 ABCjs 試聽，請使用下方練習工具！');
    return;
  }
  try {
    playing = true;
    setPlayingUi(true);
    const visualObj = renderScore();
    const audioContext = await getAudioContext();
    const buffer = new ABCJS.synth.CreateSynth();
    await buffer.init({
      audioContext,
      visualObj,
      options: {
        soundFontUrl: 'https://paulrosen.github.io/midi-js-soundfonts/abcjs/',
        program: 24, // Acoustic Guitar (nylon)
        // visualTranspose 只影響譜面；聲音只跟著「Key」升降（樂器記譜不改變實際發聲）
        midiTranspose: state.keyShift,
      },
    });
    await buffer.prime();
    if (!playing) return; // 載入期間使用者已按停止
    synth = buffer;

    timer = new ABCJS.TimingCallbacks(visualObj, {
      eventCallback: ev => {
        clearCursor();
        if (!ev) { stopPlayback(); return; } // 播放結束
        ev.elements.forEach(set => set.forEach(el => el.classList.add('abcjs-playing')));
      },
    });
    synth.start();
    timer.start();
  } catch (err) {
    console.warn('ABCjs 音訊播放失敗:', err);
    showToast('音訊庫載入失敗（可能受限於網路），可先使用下方的練習工具。');
    stopPlayback();
  }
}

export function initScore() {
  $('song-tabs').addEventListener('click', e => {
    const btn = e.target.closest('[data-song]');
    if (btn) state.set({ songIndex: parseInt(btn.dataset.song, 10) });
  });
  document.querySelectorAll('.instrument-btn').forEach(btn =>
    btn.addEventListener('click', () => state.set({ instrument: btn.dataset.instrument }))
  );
  $('transpose-down').addEventListener('click', () => state.set({ keyShift: Math.max(-6, state.keyShift - 1) }));
  $('transpose-up').addEventListener('click', () => state.set({ keyShift: Math.min(6, state.keyShift + 1) }));
  $('transpose-reset').addEventListener('click', () => state.set({ keyShift: 0 }));
  $('play-abc-btn').addEventListener('click', togglePlayback);

  state.subscribe(() => { stopPlayback(); render(); });
  render();
}
