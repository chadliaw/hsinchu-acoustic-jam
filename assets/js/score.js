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
  gchordfont: 'Kalam 16', tempofont: 'Kalam 14',
  // 段落記號（A、B…）像 Real Book 一樣加框、放大，一眼就看得到段落從哪裡開始
  partsfont: 'Kalam 22 bold', partsbox: true,
  annotationfont: 'Kalam 13', wordsfont: 'Kalam 13', vocalfont: 'Kalam 13',
};

/**
 * 手機等窄螢幕：一樣維持譜檔的換行（一行四小節），但用比較窄的寬度排版再縮放，
 * 音符少的曲子字會大一點；音符多的曲子 ABCjs 會自動撐寬，不會擠在一起。
 */
export const NARROW = 640;
export function abcLayout(el) {
  const w = el.clientWidth || 700;
  return w < NARROW ? { staffwidth: 480 } : {};
}

/**
 * 譜面上的段落記號（A、B…）：ABCjs 內建的框是四條 1px 細線、緊貼著字，
 * 而且記號浮在兩行中間，容易看成上一行的。這裡在畫完之後：
 * 換成有內距的粗框，並往下移到貼近自己那一行的和弦上方（會撞到和弦就不移）。
 */
export function boxParts(container) {
  const PAD_X = 5, PAD_Y = 2, GAP = 6;
  const box = el => { const b = el.getBBox(); return { x: b.x, y: b.y, r: b.x + b.width, b: b.y + b.height }; };
  container.querySelectorAll('g.abcjs-part').forEach(g => {
    const text = g.querySelector('text');
    if (!text) return;
    g.querySelectorAll('path').forEach(p => p.remove()); // 拿掉內建的細框
    const tb = box(text);
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('class', 'part-box');
    // 單一字母（A、B）時框接近正方形，像 Real Book
    const h = tb.b - tb.y + PAD_Y * 2;
    const w = Math.max(tb.r - tb.x + PAD_X * 2, h * 0.9);
    rect.setAttribute('x', (tb.x + tb.r) / 2 - w / 2);
    rect.setAttribute('y', tb.y - PAD_Y);
    rect.setAttribute('width', w);
    rect.setAttribute('height', h);
    g.insertBefore(rect, text);

    // 同一行的和弦（class 都帶有 abcjs-l<行號>）
    const line = [...g.classList].find(c => /^abcjs-l\d+$/.test(c));
    if (!line) return;
    const me = box(g);
    const chords = [...container.querySelectorAll(`.abcjs-chord.${line}`)].map(box).filter(c => c.y > me.b);
    if (!chords.length) return;
    const chordTop = Math.min(...chords.map(c => c.y));
    const dy = chordTop - GAP - me.b;
    if (dy <= 0) return;
    const hit = chords.some(c => c.x < me.r + 4 && c.r > me.x - 4 && c.y < me.b + dy + GAP);
    if (!hit) g.setAttribute('transform', `translate(0 ${dy.toFixed(1)})`);
  });
}

/** 和弦格、段落按鈕共用的排練記號（A、B…） */
export const rehearsal = label => `<span class="rehearsal">${esc(label)}</span>`;

const prettyKey = k => (k || '').replace(/^([A-G])b/, '$1♭').replace(/^([A-G])#/, '$1♯');

/** 曲目列表：預覽 → 本期曲目 → 各曲風 → 未分類（順序由 data.js 的 sortSongs 排好） */
function renderTabs() {
  const item = (song, idx) => `<li><button data-song="${idx}" class="${idx === state.songIndex ? 'is-on' : ''}">
    <span class="t">${song.preview ? `<span class="tag">${t('scores.previewTag')}</span>` : ''}${esc(song.title)}</span>
    <span class="m">${[prettyKey(song.key), song.bpm ? `♩=${song.bpm}` : '', song.genre].filter(Boolean).map(esc).join(' · ')}</span>
  </button></li>`;
  const rest = s => !s.preview && !s.inSetlist;
  const genres = [...new Set(state.songs.filter(s => rest(s) && s.genre).map(s => s.genre))];
  const groups = [
    { label: '', test: s => s.preview },
    { label: t('scores.setlist'), test: s => !s.preview && s.inSetlist },
    ...genres.map(g => ({ label: esc(g), test: s => rest(s) && s.genre === g })),
    { label: t('scores.noGenre'), test: s => rest(s) && !s.genre },
  ];
  $('song-tabs').innerHTML = groups.map(g => {
    const items = state.songs.map((s, i) => (g.test(s) ? item(s, i) : '')).join('');
    return items ? `${g.label ? `<p class="label">${g.label}</p>` : ''}<ol>${items}</ol>` : '';
  }).join('');
  $('picker-current').textContent = state.song.title;
  const on = $('song-tabs').querySelector('.is-on');
  if (on && getComputedStyle($('song-picker')).position === 'sticky') {
    // 只捲動列表本身，不捲動整頁
    const box = $('song-picker');
    const top = on.offsetTop - box.offsetTop;
    if (top < box.scrollTop || top + on.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top - 40;
  }
}

function renderInfo() {
  const song = state.song;
  const chart = extractChart(song.abc);
  $('song-title').textContent = song.title;
  $('song-meta').innerHTML = [
    t('scores.originalKey', { key: song.originalKey }),
    song.subtitle, song.genre,
    chart.order.length !== chart.bars.length
      ? t('common.barsPlayed', { n: chart.bars.length, played: chart.order.length })
      : t('scores.form', { n: chart.bars.length }),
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
  const visualObj = ABCJS.renderAbc('paper', state.song.abc, {
    responsive: 'resize',
    visualTranspose: state.visualShift,
    add_classes: true,
    format: ABC_FORMAT,
    paddingtop: 10, paddingbottom: 10, paddingleft: 4, paddingright: 4,
    ...abcLayout($('paper')),
  })[0];
  boxParts($('paper'));
  return visualObj;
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
    if (wanted === idx) {
      state.set({ songIndex: idx });
      setPickerOpen(false);
    }
  });
  // 手機上：曲目列表平常收起來，點「曲目」展開
  const setPickerOpen = open => {
    $('song-picker').classList.toggle('open', open);
    $('picker-toggle').setAttribute('aria-expanded', open);
  };
  $('picker-toggle').addEventListener('click', () => setPickerOpen(!$('song-picker').classList.contains('open')));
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
