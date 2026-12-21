// 樂譜頁：互動樂譜 + 和弦循環伴奏 + 上傳樂譜預覽
import { loadData, makeSong, ensureAbc } from '../data.js';
import { state, readUrlState } from '../state.js';
import { initLayout, fetchJson, showToast, scrollToHash } from '../ui.js';
import { initScore } from '../score.js';
import { createChordLooper } from '../chord-looper.js';
import { scoreToAbc } from '../mxl.js';
import { extractChart } from '../music.js';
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

// ===== 上傳樂譜預覽 =====
fetchJson('data/site.json').then(site => {
  $('upload-link').href = `https://github.com/${site.repo}/upload/${site.branch}/scores`;
}).catch(() => {});

let lastAbc = '';
let lastName = '';

async function previewFile(file) {
  const msg = $('upload-message');
  $('upload-result').classList.remove('hidden');
  msg.className = 'muted';
  msg.textContent = t('upload.converting', { name: file.name });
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
    msg.className = 'ok';
    msg.textContent = `✓ ${t('upload.done', { title: song.title, key: song.originalKey, bars })}`;
    $('scores').scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    console.error(err);
    msg.className = 'err';
    msg.textContent = `✗ ${t('upload.failed', { msg: err.message })}`;
  }
}

$('score-file').addEventListener('change', e => { const f = e.target.files[0]; if (f) previewFile(f); e.target.value = ''; });
const zone = $('drop-zone');
zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('over'); });
zone.addEventListener('dragleave', () => zone.classList.remove('over'));
zone.addEventListener('drop', e => {
  e.preventDefault();
  zone.classList.remove('over');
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
  showToast(t('upload.downloaded'));
});
