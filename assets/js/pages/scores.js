// 樂譜頁：互動樂譜 + 和弦循環伴奏 + 上傳樂譜預覽
import { loadData, makeSong } from '../data.js';
import { state, readUrlState } from '../state.js';
import { initLayout, fetchJson, showToast } from '../ui.js';
import { initScore } from '../score.js';
import { createChordLooper } from '../chord-looper.js';
import { scoreToAbc } from '../mxl.js';
import { extractChart } from '../music.js';

const $ = id => document.getElementById(id);
initLayout('scores');

try {
  const data = await loadData();
  if (!data.songs.length) throw new Error('scores/ 資料夾裡還沒有任何曲目');
  state.songs = data.songs;
  Object.assign(state, readUrlState(data.songs));
  initScore();
  createChordLooper();
} catch (err) {
  console.error(err);
  $('paper').innerHTML = `
    <p class="text-sm text-espresso/70 py-8 text-center">
      曲庫載入失敗：${err.message}<br>
      <span class="text-espresso/50">若是直接雙擊開啟 HTML 檔，請改用本機伺服器（見 README.md）。</span>
    </p>`;
}

// ===== 上傳樂譜預覽 =====
fetchJson('data/site.json').then(site => {
  $('upload-link').href = `https://github.com/${site.repo}/upload/${site.branch}/scores`;
}).catch(() => {});

let lastAbc = '';
let lastName = '';

async function previewFile(file) {
  const msg = $('upload-message');
  $('upload-result').classList.remove('hidden');
  msg.className = 'text-sm text-espresso/70';
  msg.textContent = `正在轉換 ${file.name}…`;
  try {
    const abc = await scoreToAbc(file.name, { buffer: () => file.arrayBuffer(), text: () => file.text() });
    const song = { ...makeSong(abc, { id: 'preview', title: file.name }), preview: true, file: null };
    if (typeof ABCJS !== 'undefined') {
      const warnings = ABCJS.renderAbc(document.createElement('div'), abc)[0]?.warnings ?? [];
      if (warnings.length) console.warn('ABC 警告：', warnings);
    }
    lastAbc = abc;
    lastName = file.name.replace(/\.[^.]+$/, '');
    $('upload-abc').value = abc;

    // 放進曲目清單最前面並切換過去（重新上傳會取代上一個預覽）
    const songs = state.songs.filter(s => !s.preview);
    songs.unshift(song);
    state.songs = songs;
    state.set({ songIndex: 0, keyShift: 0 });

    const bars = extractChart(abc).bars.length;
    msg.className = 'text-sm text-forest font-semibold';
    msg.textContent = `✓ 轉換完成：《${song.title}》，${song.originalKey}，${bars} 小節。`;
    $('scores').scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    console.error(err);
    msg.className = 'text-sm text-red-700 font-semibold';
    msg.textContent = `✗ 轉換失敗：${err.message}`;
  }
}

$('score-file').addEventListener('change', e => { const f = e.target.files[0]; if (f) previewFile(f); e.target.value = ''; });
const zone = $('drop-zone');
zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('border-wood', 'bg-wood/5'); });
zone.addEventListener('dragleave', () => zone.classList.remove('border-wood', 'bg-wood/5'));
zone.addEventListener('drop', e => {
  e.preventDefault();
  zone.classList.remove('border-wood', 'bg-wood/5');
  const f = e.dataTransfer.files[0];
  if (f) previewFile(f);
});
$('download-abc').addEventListener('click', () => {
  if (!lastAbc) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lastAbc], { type: 'text/plain' }));
  a.download = `${lastName || 'score'}.abc`;
  a.click();
  URL.revokeObjectURL(a.href);
  showToast('已下載 ABC 檔');
});
