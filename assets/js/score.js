// 互動樂譜：曲目切換、樂器記譜移調、音樂會調升降、ABCjs 渲染與試聽（含播放游標）
import { state, INSTRUMENTS } from './state.js';
import { extractChart } from './music.js';
import { getAudioContext } from './audio.js';
import { showToast } from './ui.js';
import { ensureAbc } from './data.js';
import { t, esc } from './i18n.js';

const $ = id => document.getElementById(id);

let synth = null;
let timer = null;
let playing = false;

/** 譜面字體：和弦、標題、段落記號用手寫體，像 Real Book */
export const ABC_FORMAT = {
  titlefont: 'Kalam 24', subtitlefont: 'Kalam 16', composerfont: 'Kalam 14',
  gchordfont: 'Kalam 16', partsfont: 'Kalam 15', tempofont: 'Kalam 14',
  annotationfont: 'Kalam 13', wordsfont: 'Kalam 13', vocalfont: 'Kalam 13',
};

/** 手機等窄螢幕：改成一行兩小節，避免整行四小節被縮得太小看不清楚 */
export const NARROW = 640;
export function abcLayout(el) {
  const w = el.clientWidth || 700;
  return w < NARROW
    ? { staffwidth: Math.max(260, w - 12), wrap: { minSpacing: 1.6, maxSpacing: 2.6, preferredMeasuresPerLine: 2 } }
    : {};
}

/** 和弦格、段落按鈕共用的排練記號（A、B…） */
export const rehearsal = label => `<span class="rehearsal">${esc(label)}</span>`;

function renderTabs() {
  $('song-tabs').innerHTML = state.songs.map((song, idx) => `
    <button data-song="${idx}" class="${idx === state.songIndex ? 'is-on' : ''}">${
      song.preview ? `<span class="tag">${t('scores.previewTag')}</span> ` : ''}${esc(song.title)}${
      song.genre ? `<span class="g">${esc(song.genre)}</span>` : ''}</button>`).join('');
  $('song-tabs').querySelector('.is-on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function renderInfo() {
  const song = state.song;
  const chart = extractChart(song.abc);
  $('song-title').textContent = song.title;
  $('song-meta').innerHTML = [
    t('scores.originalKey', { key: song.originalKey }),
    song.subtitle, song.genre,
    t('scores.form', { n: chart.bars.length }),
    `♩=${song.bpm}`,
  ].filter(Boolean).map(s => `<span>${esc(s)}</span>`).join('') +
    (song.reference ? `<a href="${esc(song.reference)}" target="_blank" rel="noopener noreferrer">${t('scores.youtube')}</a>` : '');

  $('song-comping-tip').textContent = song.compingTip;
  $('song-solo-tip').textContent = song.soloTip;
  $('song-tips').classList.toggle('hidden', !song.compingTip && !song.soloTip);
  const src = $('song-source');
  src.classList.toggle('hidden', !song.file);
  if (song.file) { src.href = song.file; src.textContent = `↓ ${t('scores.download', { ext: song.file.split('.').pop().toUpperCase() })}`; }

  // 段落地圖：寬度依小節數
  $('form-map').innerHTML = chart.sections.map(s => `
    <div style="flex-grow:${s.length}"><b>${esc(s.label || '—')}</b><span>${t('common.bars', { n: s.length })}</span></div>`).join('');

  // 移調控制狀態
  $('transpose-display').textContent = state.keyShift > 0 ? `+${state.keyShift}` : `${state.keyShift}`;
  document.querySelectorAll('.instrument-btn').forEach(btn =>
    btn.classList.toggle('is-on', btn.dataset.instrument === state.instrument));
  const inst = INSTRUMENTS[state.instrument];
  $('key-summary').innerHTML = state.instrument === 'c'
    ? t('scores.currentKey', { key: state.concertKeyName() })
    : t('scores.transposed', {
      concert: state.concertKeyName(), part: inst.label.replace('b', '♭'),
      written: state.writtenKeyName(), hint: t(inst.hint),
    });
}

function renderScore() {
  if (typeof ABCJS === 'undefined') {
    $('paper').innerHTML = `<p class="muted">${t('scores.noEngine')}</p>`;
    return null;
  }
  return ABCJS.renderAbc('paper', state.song.abc, {
    responsive: 'resize',
    visualTranspose: state.visualShift,
    add_classes: true,
    format: ABC_FORMAT,
    paddingtop: 10, paddingbottom: 10, paddingleft: 4, paddingright: 4,
    ...abcLayout($('paper')),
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
  $('play-text').textContent = t(on ? 'scores.stop' : 'scores.play');
  $('play-icon').textContent = on ? '■' : '▶';
  $('play-abc-btn').classList.toggle('is-live', on);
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
    showToast(t('scores.noAudio'));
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
    showToast(t('scores.audioFailed'));
    stopPlayback();
  }
}

export function initScore() {
  let wanted = null; // 最後一次點的曲目：連點好幾首時，只切到最後那一首
  $('song-tabs').addEventListener('click', async e => {
    const btn = e.target.closest('[data-song]');
    if (!btn) return;
    const idx = parseInt(btn.dataset.song, 10);
    const song = state.songs[idx];
    wanted = idx;
    if (!song.abc) {
      btn.classList.add('is-loading');
      try {
        await ensureAbc(song);
      } catch (err) {
        console.error(err);
        showToast(t('scores.songFailed', { title: song.title }));
        return;
      } finally {
        btn.classList.remove('is-loading');
      }
    }
    if (wanted === idx) state.set({ songIndex: idx });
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

  // 旋轉手機或調整視窗跨過窄螢幕門檻時，重新排版譜面
  let narrow = $('paper').clientWidth < NARROW;
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const now = $('paper').clientWidth < NARROW;
      if (now !== narrow && !playing) { narrow = now; renderScore(); }
    }, 200);
  });
}
