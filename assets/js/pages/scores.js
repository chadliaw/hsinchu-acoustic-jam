// 樂譜頁：互動樂譜 + 和弦循環伴奏 + 新增／編輯樂譜
import { loadData, ensureAbc } from '../data.js';
import { state, readUrlState } from '../state.js';
import { initLayout, scrollToHash } from '../ui.js';
import { initScore } from '../score.js';
import { initEditor } from '../editor.js';
import { createChordLooper } from '../chord-looper.js';
import { t, esc } from '../i18n.js';

const $ = id => document.getElementById(id);
initLayout('scores');

try {
  const data = await loadData();
  if (!data.songs.length) throw new Error(t('scores.empty'));
  state.songs = data.songs;
  Object.assign(state, readUrlState(data.songs));
  // 一開始只載入要顯示的那一首；網址指定的曲目壞掉時，退回第一首
  try {
    await ensureAbc(state.song);
  } catch (err) {
    console.warn(`曲目 ${state.song.file} 載入失敗：`, err);
    if (state.songIndex === 0) throw err;
    state.songIndex = 0;
    await ensureAbc(state.song);
  }
  initScore();
  createChordLooper();
  scrollToHash();
} catch (err) {
  console.error(err);
  $('paper').innerHTML = `<p>${esc(t('scores.loadFailed', { msg: err.message }))}<br><span class="muted small">${t('scores.localHint')}</span></p>`;
}
// 新增／編輯樂譜（曲庫載入失敗時，轉換 MXL 也還能用）
initEditor();

