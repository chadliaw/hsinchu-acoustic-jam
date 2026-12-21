// 樂譜頁：互動樂譜 + 和弦循環伴奏
import { loadData } from '../data.js';
import { state, readUrlState } from '../state.js';
import { initLayout } from '../ui.js';
import { initScore } from '../score.js';
import { createChordLooper } from '../chord-looper.js';

initLayout('scores');

try {
  const data = await loadData();
  state.songs = data.songs;
  Object.assign(state, readUrlState(data.songs));
  initScore();
  createChordLooper();
} catch (err) {
  console.error(err);
  document.getElementById('paper').innerHTML = `
    <p class="text-sm text-espresso/70 py-8 text-center">
      曲庫載入失敗：${err.message}<br>
      <span class="text-espresso/50">若是直接雙擊開啟 HTML 檔，請改用本機伺服器（見 README.md）。</span>
    </p>`;
}
