// 樂譜頁：互動樂譜 + 和弦循環伴奏 + 上傳樂譜預覽
import { loadData, makeSong, ensureAbc } from '../data.js';
import { state, readUrlState } from '../state.js';
import { initLayout, fetchJson, showToast, scrollToHash } from '../ui.js';
import { initScore, ABC_FORMAT, boxParts } from '../score.js';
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

// ===== 新增樂譜：MXL / MusicXML → ABC 轉換工具 =====
// 網站上的譜一律是 ABC。這裡把 MuseScore 匯出的檔案轉成 ABC，讓人直接修改、即時預覽，
// 再一鍵打開 GitHub 的「新增檔案」頁（檔名與內容都已填好）。
let site = { repo: 'chadliaw/hsinchu-acoustic-jam', branch: 'main' };
fetchJson('data/site.json').then(s => { site = s; }).catch(() => {});

const JSZIP_URL = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';
let jszipLoading = null;
/** JSZip 只有轉換 .mxl 時才需要，等用到再下載，一般訪客不用載入 */
function loadJsZip() {
  if (typeof JSZip !== 'undefined') return Promise.resolve();
  jszipLoading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = JSZIP_URL;
    s.onload = resolve;
    s.onerror = () => { jszipLoading = null; reject(new Error('JSZip')); };
    document.head.appendChild(s);
  });
  return jszipLoading;
}

/** 曲名 → 建議檔名：英文小寫、數字、連字號 */
const slugify = s => (s || '').toLowerCase()
  .replace(/\(.*?\)|\[.*?\]/g, ' ')
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const VALID_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const abcField = (abc, f) => (new RegExp(`^${f}:\\s*(.+)$`, 'm').exec(abc) || [])[1]?.trim() || '';
const currentAbc = () => $('upload-abc').value;
const currentName = () => $('upload-name').value.trim();

/** 檔名檢查：格式、是否和現有曲子撞名 */
function checkName() {
  const name = currentName();
  const note = $('upload-name-note');
  let msg; let bad = false;
  if (!VALID_NAME.test(name)) { msg = t('upload.nameBad'); bad = true; }
  else if (state.songs.some(s => !s.preview && s.id === name)) { msg = t('upload.nameExists', { name }); bad = true; }
  else msg = t('upload.nameOk', { name });
  note.textContent = msg;
  note.classList.toggle('err', bad);
  $('create-on-github').disabled = bad;
  return !bad;
}

/** 依目前的 ABC 文字：更新下方預覽、訊息，以及曲目列表裡的「預覽」 */
function refreshPreview({ switchTo = false } = {}) {
  const abc = currentAbc();
  const msg = $('upload-message');
  try {
    if (typeof ABCJS !== 'undefined') {
      const warnings = ABCJS.renderAbc('upload-paper', abc, { responsive: 'resize', add_classes: true, format: ABC_FORMAT })[0]?.warnings ?? [];
      boxParts($('upload-paper'));
      if (warnings.length) console.warn('ABC 警告：', warnings);
    }
    const song = { ...makeSong(abc, { id: 'preview', title: abcField(abc, 'T') || 'Untitled' }), preview: true, file: null };
    const current = state.song;
    const hadPreview = state.songs.some(s => s.preview);
    state.songs = [song, ...state.songs.filter(s => !s.preview)];
    if (switchTo) state.set({ songIndex: 0, keyShift: 0 });
    else if (current?.preview) state.set({ songIndex: 0 });          // 正在看預覽：跟著更新
    else if (!hadPreview) state.set({ songIndex: state.songs.indexOf(current) }); // 列表多了一首，位置往後移

    const bars = extractChart(abc).bars.length;
    msg.className = 'ok';
    msg.innerHTML = `✓ ${esc(t('upload.done', { title: song.title, key: song.originalKey, bars }))}<br><span class="muted small">${t('upload.inList')}</span>`;
  } catch (err) {
    console.error(err);
    msg.className = 'err';
    msg.textContent = `✗ ${t('upload.failed', { msg: err.message })}`;
  }
}

async function previewFile(file) {
  const msg = $('upload-message');
  $('upload-result').classList.remove('hidden');
  msg.className = 'muted';
  msg.textContent = t('upload.converting', { name: file.name });
  try {
    if (/\.mxl$/i.test(file.name)) await loadJsZip();
    const abc = await scoreToAbc(file.name, { buffer: () => file.arrayBuffer(), text: () => file.text() });
    $('upload-abc').value = abc;
    $('upload-name').value = slugify(abcField(abc, 'T')) || slugify(file.name.replace(/\.[^.]+$/, '')) || 'new-song';
    checkName();
    // 預覽曲目放進列表最上面並切過去（重新轉換會取代上一個預覽）
    refreshPreview({ switchTo: true });
    $('upload-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    console.error(err);
    msg.className = 'err';
    msg.textContent = `✗ ${t('upload.failed', { msg: err.message })}`;
  }
}

// 修改 ABC 文字時，停下來 0.4 秒就更新預覽
let editTimer = null;
$('upload-abc').addEventListener('input', () => {
  clearTimeout(editTimer);
  editTimer = setTimeout(() => refreshPreview(), 400);
});
$('upload-name').addEventListener('input', checkName);

async function copyAbc() {
  try { await navigator.clipboard.writeText(currentAbc()); return true; } catch { return false; }
}

$('create-on-github').addEventListener('click', async () => {
  if (!checkName()) return;
  const copied = await copyAbc();
  const base = `https://github.com/${site.repo}/new/${site.branch}/scores?filename=${encodeURIComponent(currentName() + '.abc')}`;
  const full = `${base}&value=${encodeURIComponent(currentAbc())}`;
  // 網址太長 GitHub 會拒絕：只帶檔名，內容請使用者貼上（已經複製好了）
  if (full.length <= 7500) window.open(full, '_blank', 'noopener');
  else {
    window.open(base, '_blank', 'noopener');
    showToast(t(copied ? 'upload.tooLong' : 'upload.tooLongNoCopy'));
  }
});
$('copy-abc').addEventListener('click', async () => {
  showToast(t((await copyAbc()) ? 'upload.copied' : 'upload.copyFailed'));
});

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
  if (!currentAbc()) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([currentAbc()], { type: 'text/plain' }));
  a.download = `${currentName() || 'score'}.abc`;
  a.click();
  URL.revokeObjectURL(a.href);
  showToast(t('upload.downloaded'));
});
