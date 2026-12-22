// 樂譜編輯器：新增（MXL → ABC）與編輯現有曲目，並可直接從網站存回 GitHub。
// 網站是純靜態的，存檔用 GitHub 的 Contents API；每位編輯者在自己的瀏覽器裡放一把
// 只能改這個 repo 內容的金鑰（fine-grained personal access token），金鑰不會出現在網站程式裡。
import { makeSong, sortSongs } from './data.js';
import { state } from './state.js';
import { fetchJson, showToast } from './ui.js';
import { ABC_FORMAT, boxParts } from './score.js';
import { scoreToAbc } from './mxl.js';
import { extractChart } from './music.js';
import { t, esc } from './i18n.js';

const $ = id => document.getElementById(id);
const TOKEN_KEY = 'hsj-gh-token';
const JSZIP_URL = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';
const VALID_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

let site = { repo: 'chadliaw/hsinchu-acoustic-jam', branch: 'main' };
/** 正在編輯的現有曲目：{ song, original }；新增曲目時為 null */
let editing = null;
let editTimer = null;

// ===== 小工具 =====
const abcField = (abc, f) => (new RegExp(`^${f}:\\s*(.+)$`, 'm').exec(abc) || [])[1]?.trim() || '';
const currentAbc = () => $('upload-abc').value;
const currentName = () => $('upload-name').value.trim();
const sameText = (a, b) => a.replace(/\r/g, '').trimEnd() === b.replace(/\r/g, '').trimEnd();

/** 曲名 → 建議檔名：英文小寫、數字、連字號 */
const slugify = s => (s || '').toLowerCase()
  .replace(/\(.*?\)|\[.*?\]/g, ' ')
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const toBase64 = s => { let bin = ''; new TextEncoder().encode(s).forEach(b => { bin += String.fromCharCode(b); }); return btoa(bin); };
const fromBase64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));

const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } };
const setToken = v => { try { v ? localStorage.setItem(TOKEN_KEY, v) : localStorage.removeItem(TOKEN_KEY); } catch { /* 無痕模式 */ } };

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

// ===== GitHub API =====
const api = path => `https://api.github.com/repos/${site.repo}${path}`;
const ghHeaders = token => ({
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
});

/** 把 GitHub 的錯誤轉成看得懂的話 */
async function ghError(res) {
  let detail = '';
  try { detail = (await res.json()).message || ''; } catch { /* 沒有內容 */ }
  if (res.status === 401) return t('editor.errToken');
  if (res.status === 403 || res.status === 404) return t('editor.errPermission');
  if (res.status === 409 || res.status === 422) return t('editor.errConflict');
  return t('editor.errOther', { status: res.status, detail });
}

/** 讀 GitHub 上最新的檔案：{ sha, text }；檔案不存在時回傳 null */
async function getFile(path) {
  const res = await fetch(`${api(`/contents/${path}`)}?ref=${encodeURIComponent(site.branch)}`, { headers: ghHeaders(getToken()), cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(await ghError(res));
  const file = await res.json();
  return { sha: file.sha, text: file.content ? fromBase64(file.content) : '' };
}

/** 寫入（新增或覆蓋）一個檔案，回傳 GitHub 的結果（含這次 commit 的連結） */
async function putFile(path, text, sha, message) {
  const res = await fetch(api(`/contents/${path}`), {
    method: 'PUT',
    headers: { ...ghHeaders(getToken()), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      content: toBase64(text.endsWith('\n') ? text : `${text}\n`),
      branch: site.branch,
      ...(sha ? { sha } : {}),
    }),
  });
  if (!res.ok) throw new Error(await ghError(res));
  return res.json();
}

/** 存譜：先讀 GitHub 上的最新版本，確認沒有被別人改過，再寫入 */
async function saveToGitHub({ name, abc, isNew, original }) {
  const path = `scores/${name}.abc`;
  const cur = await getFile(path);
  if (cur) {
    if (isNew) throw new Error(t('editor.errExists', { name }));
    // 打開編輯器之後，GitHub 上的檔案被改過（別人存過、或剛從 GitHub 改過還沒部署）：不要蓋掉
    if (original != null && !sameText(cur.text, original)) throw new Error(t('editor.errChanged'));
  } else if (!isNew) {
    throw new Error(t('editor.errMissing', { path }));
  }
  return putFile(path, abc, cur?.sha, `${isNew ? 'Add' : 'Update'} ${path} from the website`);
}

/**
 * 存曲目資訊：只改 data/songs.json 裡這一首的那一筆，其他曲子的資料照原樣保留。
 * 這一筆在 GitHub 上若已經和打開時不同（別人改過），就不存，以免蓋掉。
 */
async function saveMetaToGitHub(id, entry, originalEntry) {
  const path = 'data/songs.json';
  const cur = await getFile(path);
  let data = { songs: [] };
  if (cur) {
    try { data = JSON.parse(cur.text); } catch { throw new Error(t('meta.errBroken')); }
  }
  const list = Array.isArray(data.songs) ? data.songs : (data.songs = []);
  const idx = list.findIndex(s => s.id === id);
  if (canonMeta(idx >= 0 ? list[idx] : null) !== canonMeta(originalEntry)) throw new Error(t('meta.errChanged'));
  const keep = canonMeta(entry) !== '';
  if (idx >= 0) { if (keep) list[idx] = entry; else list.splice(idx, 1); }
  else if (keep) list.push(entry);
  return putFile(path, JSON.stringify(data, null, 2), cur?.sha, `Update song info for ${id} from the website`);
}

// ===== 曲目資訊表單（data/songs.json 的一筆） =====
// 表單欄位 → songs.json 的欄位；英文寫在 en 裡
const META_FIELDS = { genre: 'meta-genre', feel: 'meta-feel', subtitle: 'meta-subtitle', reference: 'meta-reference', compingTip: 'meta-comping', soloTip: 'meta-solo' };
const META_EN = { subtitle: 'meta-subtitle-en', compingTip: 'meta-comping-en', soloTip: 'meta-solo-en' };
const FEELS = ['pompe', 'strum', 'pad'];

const sortKeys = v => (v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sortKeys(v[k])])) : v);
/** 比較兩筆曲目資訊用：不看 id 和欄位順序；沒有資料時是空字串 */
function canonMeta(e) {
  if (!e) return '';
  const { id, ...rest } = e;
  return Object.keys(rest).length ? JSON.stringify(sortKeys(rest)) : '';
}
const clone = v => (v == null ? v : JSON.parse(JSON.stringify(v)));

function fillMetaForm(raw) {
  const r = raw || {};
  $('meta-feel').innerHTML = [`<option value="">${t('meta.feelDefault')}</option>`,
    ...FEELS.map(f => `<option value="${f}">${t(`looper.${f}`)}</option>`)].join('');
  Object.entries(META_FIELDS).forEach(([k, id]) => { $(id).value = r[k] ?? ''; });
  Object.entries(META_EN).forEach(([k, id]) => { $(id).value = r.en?.[k] ?? ''; });
  const genres = [...new Set(state.songs.map(s => s.genre).filter(Boolean))].sort();
  $('meta-genre-list').innerHTML = genres.map(g => `<option value="${esc(g)}">`).join('');
  $('meta-note').textContent = '';
}

/** 表單 → songs.json 的一筆；表單沒有的欄位（例如手動加的 title）照原樣保留，舊的 bpm 拿掉（速度看譜的 Q:） */
function readMetaForm(id, base) {
  const out = { id };
  Object.entries(base || {}).forEach(([k, v]) => {
    if (k !== 'id' && k !== 'en' && k !== 'bpm' && !(k in META_FIELDS)) out[k] = v;
  });
  Object.entries(META_FIELDS).forEach(([k, el]) => { const v = $(el).value.trim(); if (v) out[k] = v; });
  const en = { ...(base?.en || {}) };
  Object.entries(META_EN).forEach(([k, el]) => { const v = $(el).value.trim(); if (v) en[k] = v; else delete en[k]; });
  if (Object.keys(en).length) out.en = en;
  // 維持原本的欄位順序，GitHub 上看修改時只會看到真的有變的那幾行
  const order = ['id', ...Object.keys(base || {}), 'subtitle', 'genre', 'feel', 'reference', 'compingTip', 'soloTip', 'en'];
  return Object.fromEntries([...new Set(order)].filter(k => k in out).map(k => [k, out[k]]));
}

/** 參考連結要是 http(s) 網址 */
function checkMeta() {
  const ref = $('meta-reference').value.trim();
  const bad = ref && !/^https?:\/\/\S+$/i.test(ref);
  $('meta-note').className = `small ${bad ? 'err' : ''}`;
  $('meta-note').textContent = bad ? t('meta.badUrl') : '';
  return !bad;
}

/** 目前表單代表的這一筆（編輯中用曲目代號；新增時用填的檔名） */
const currentMeta = () => readMetaForm(editing ? editing.song.id : currentName(), editing ? editing.originalRaw : null);

/** 有沒有還沒存的修改（譜或曲目資訊） */
function isDirty() {
  if (!editing) return false;
  return !sameText(currentAbc(), editing.original) || canonMeta(currentMeta()) !== canonMeta(editing.originalRaw);
}

// ===== 畫面狀態 =====
function renderHead() {
  const head = $('editor-head');
  head.innerHTML = editing
    ? `<span>${t('editor.editing')} <b>${esc(editing.song.title)}</b></span><button id="close-editor" class="linkbtn">${t('editor.close')}</button>`
    : `<span><b>${t('editor.newSong')}</b></span>`;
  $('upload-name').readOnly = !!editing;
  $('revert-edit').classList.toggle('hidden', !editing);
  $('create-on-github').textContent = t(editing ? 'editor.editOnGitHub' : 'upload.create');
  head.querySelector('#close-editor')?.addEventListener('click', closeEditor);
}

function renderToken() {
  const has = !!getToken();
  $('token-state').textContent = has ? t('editor.tokenSet') : t('editor.tokenNotSet');
  $('token-state').className = has ? 'ok' : 'muted';
  $('save-to-site').textContent = t(has ? 'editor.save' : 'editor.saveNeedsToken');
  $('token-steps').innerHTML = t('editor.tokenSteps', { repo: esc(site.repo.split('/')[1] || site.repo) });
}

/** 檔名檢查：格式、是否和現有曲子撞名（編輯現有曲目時不能改檔名） */
function checkName() {
  const note = $('upload-name-note');
  if (editing) {
    note.textContent = t('editor.fixedName');
    note.classList.remove('err');
    return true;
  }
  const name = currentName();
  let msg; let bad = false;
  if (!VALID_NAME.test(name)) { msg = t('upload.nameBad'); bad = true; }
  else if (state.songs.some(s => !s.preview && s.id === name)) { msg = t('upload.nameExists', { name }); bad = true; }
  else msg = t('upload.nameOk', { name });
  note.textContent = msg;
  note.classList.toggle('err', bad);
  $('create-on-github').disabled = bad;
  $('save-to-site').disabled = bad;
  return !bad;
}

function setStatus(html, cls = '') {
  $('save-status').className = `small ${cls}`;
  $('save-status').innerHTML = html;
}

/** 曲目列表換了（加入或移除預覽）之後，讓畫面維持在原本那首 */
function replaceSongs(songs, keep) {
  state.songs = songs;
  const idx = songs.indexOf(keep);
  state.set({ songIndex: idx === -1 ? 0 : idx });
}

/**
 * 依目前的 ABC 文字更新下方預覽；
 * 新增曲目：放進曲目列表最上面的「預覽」；編輯現有曲目：直接更新那一首，上方的譜和和弦循環跟著變。
 */
function refreshPreview({ switchTo = false } = {}) {
  const abc = currentAbc();
  const msg = $('upload-message');
  try {
    if (typeof ABCJS !== 'undefined') {
      const warnings = ABCJS.renderAbc('upload-paper', abc, { responsive: 'resize', add_classes: true, format: ABC_FORMAT })[0]?.warnings ?? [];
      boxParts($('upload-paper'));
      if (warnings.length) console.warn('ABC 警告：', warnings);
    }
    let song;
    if (editing) {
      song = editing.song;
      song.rawMeta = currentMeta();
      Object.assign(song, makeSong(abc, song.entry, song.rawMeta));
      // 曲風可能改了：重新排序，畫面維持在這首
      const current = state.song;
      state.songs = sortSongs(state.songs);
      const idx = state.songs.indexOf(current === song || switchTo ? song : current);
      state.set(switchTo ? { songIndex: idx, keyShift: 0 } : { songIndex: idx });
    } else {
      song = { ...makeSong(abc, { id: 'preview', title: abcField(abc, 'T') || 'Untitled' }, currentMeta()), preview: true, file: null };
      const current = state.song;
      const songs = [song, ...state.songs.filter(s => !s.preview)];
      if (switchTo) { state.songs = songs; state.set({ songIndex: 0, keyShift: 0 }); }
      else replaceSongs(songs, current?.preview ? song : current);
    }
    const bars = extractChart(abc).bars.length;
    msg.className = 'ok';
    msg.innerHTML = editing
      ? `✓ ${esc(t('editor.previewing', { key: song.originalKey, bars }))}`
      : `✓ ${esc(t('upload.done', { title: song.title, key: song.originalKey, bars }))}<br><span class="muted small">${t('upload.inList')}</span>`;
  } catch (err) {
    console.error(err);
    msg.className = 'err';
    msg.textContent = `✗ ${t('upload.failed', { msg: err.message })}`;
  }
}

function showEditor() {
  $('upload-result').classList.remove('hidden');
  renderHead();
  renderToken();
  checkName();
  setStatus('');
}

/** 「編輯這首」：把目前曲目的 ABC 放進編輯器 */
export function openEditor(song) {
  if (!song?.abc || song.preview) return;
  if (editing?.song === song && !$('upload-result').classList.contains('hidden')) {
    $('upload').scrollIntoView({ behavior: 'smooth', block: 'start' });  // 已經在編輯這首：保留修改
    return;
  }
  if (isDirty() && !confirm(t('editor.confirmDiscard'))) return;
  restoreUnsaved();
  // 編輯現有曲目時，不需要預覽曲目
  if (state.songs.some(s => s.preview)) replaceSongs(state.songs.filter(s => !s.preview), song);
  const raw = song.rawMeta && Object.keys(song.rawMeta).length ? clone(song.rawMeta) : null;
  editing = { song, original: song.abc, originalRaw: raw };
  $('upload-abc').value = song.abc;
  $('upload-name').value = song.id;
  fillMetaForm(raw);
  showEditor();
  refreshPreview();
  $('upload').scrollIntoView({ behavior: 'smooth', block: 'start' });
  setTimeout(() => $('upload-abc').focus({ preventScroll: true }), 400);
}

/** 沒存的修改不要留在網站上：還原成打開時的樣子 */
function restoreUnsaved() {
  if (!editing) return;
  const song = editing.song;
  if (sameText(song.abc, editing.original) && canonMeta(song.rawMeta) === canonMeta(editing.originalRaw)) return;
  song.rawMeta = clone(editing.originalRaw) || {};
  Object.assign(song, makeSong(editing.original, song.entry, song.rawMeta));
  const current = state.song;
  state.songs = sortSongs(state.songs);
  state.set({ songIndex: state.songs.indexOf(current) });
}

function closeEditor() {
  if (isDirty() && !confirm(t('editor.confirmDiscard'))) return;
  restoreUnsaved();
  editing = null;
  $('upload-result').classList.add('hidden');
  $('scores').scrollIntoView({ behavior: 'smooth' });
}

async function convertFile(file) {
  const msg = $('upload-message');
  if (isDirty() && !confirm(t('editor.confirmDiscard'))) return;
  restoreUnsaved();
  editing = null;
  fillMetaForm(null);
  $('upload-result').classList.remove('hidden');
  msg.className = 'muted';
  msg.textContent = t('upload.converting', { name: file.name });
  try {
    if (/\.mxl$/i.test(file.name)) await loadJsZip();
    const abc = await scoreToAbc(file.name, { buffer: () => file.arrayBuffer(), text: () => file.text() });
    $('upload-abc').value = abc;
    $('upload-name').value = slugify(abcField(abc, 'T')) || slugify(file.name.replace(/\.[^.]+$/, '')) || 'new-song';
    showEditor();
    refreshPreview({ switchTo: true });
    $('upload-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    console.error(err);
    msg.className = 'err';
    msg.textContent = `✗ ${t('upload.failed', { msg: err.message })}`;
  }
}

async function onSave() {
  if (!getToken()) {
    $('token-box').open = true;
    $('token-box').scrollIntoView({ behavior: 'smooth', block: 'center' });
    setStatus(t('editor.needToken'), 'muted');
    return;
  }
  if (!checkName()) return;
  if (!checkMeta()) { $('meta-reference').focus(); return; }
  const abc = currentAbc();
  const name = currentName();
  const meta = currentMeta();
  const abcDirty = !editing || !sameText(abc, editing.original);
  const metaDirty = canonMeta(meta) !== canonMeta(editing ? editing.originalRaw : null);
  if (!abcDirty && !metaDirty) { setStatus(t('editor.noChanges'), 'muted'); return; }
  const btn = $('save-to-site');
  btn.disabled = true;
  setStatus(t('editor.saving'), 'muted');
  const commitLink = r => (r?.commit?.html_url
    ? ` <a href="${esc(r.commit.html_url)}" target="_blank" rel="noopener noreferrer">${t('editor.viewCommit')}</a>` : '');
  let link = '';
  let abcSaved = false;
  try {
    // 1. 譜（scores/<id>.abc）
    if (abcDirty) {
      link = commitLink(await saveToGitHub({ name, abc, isNew: !editing, original: editing?.original }));
      abcSaved = true;
      if (editing) {
        editing.original = abc;
      } else {
        // 新曲目：把預覽換成正式的曲目，之後就是「編輯這首」
        const file = `scores/${name}.abc`;
        const entry = { id: name, file, title: abcField(abc, 'T') || name };
        const song = { ...makeSong(abc, entry, meta), id: name, file, entry, rawMeta: meta, inSetlist: false };
        replaceSongs(sortSongs([...state.songs.filter(s => !s.preview), song]), song);
        editing = { song, original: abc, originalRaw: null };
        renderHead();
        checkName();
      }
    }
    // 2. 曲目資訊（data/songs.json 裡的這一筆）
    if (metaDirty) {
      link = commitLink(await saveMetaToGitHub(name, meta, editing.originalRaw));
      editing.originalRaw = canonMeta(meta) ? clone(meta) : null;
    }
    setStatus(`✓ ${t('editor.saved')}${link}`, 'ok');
    showToast(t('editor.savedToast'));
  } catch (err) {
    console.error(err);
    const msg = esc(err.message || t('editor.errNetwork'));
    setStatus(abcSaved ? `✗ ${t('meta.partial', { msg })}${link}` : `✗ ${msg}`, 'err');
  } finally {
    btn.disabled = false;
  }
}

async function onTokenSave() {
  const value = $('token-input').value.trim();
  const msg = $('token-msg');
  if (!value) return;
  msg.className = 'small muted';
  msg.textContent = t('editor.tokenChecking');
  try {
    const res = await fetch(api(''), { headers: ghHeaders(value), cache: 'no-store' });
    if (!res.ok) throw new Error(await ghError(res));
    setToken(value);
    $('token-input').value = '';
    msg.className = 'small ok';
    msg.textContent = `✓ ${t('editor.tokenOk')}`;
    renderToken();
  } catch (err) {
    msg.className = 'small err';
    msg.textContent = `✗ ${err.message || t('editor.errNetwork')}`;
  }
}

export function initEditor() {
  fetchJson('data/site.json').then(s => { site = s; renderToken(); }).catch(() => {});
  renderToken();

  $('edit-song').addEventListener('click', () => openEditor(state.song));
  // 預覽中的曲目沒有檔案可編輯
  const syncEditButton = () => $('edit-song').classList.toggle('hidden', !!state.song?.preview);
  state.subscribe(syncEditButton);
  syncEditButton();

  // 修改 ABC 文字時，停下來 0.4 秒就更新預覽
  $('upload-abc').addEventListener('input', () => {
    clearTimeout(editTimer);
    editTimer = setTimeout(() => refreshPreview(), 400);
    setStatus('');
  });
  $('upload-name').addEventListener('input', checkName);

  // 曲目資訊：改了就更新上方的曲目（曲風分組、提示、伴奏型態），停 0.4 秒再更新
  let metaTimer = null;
  $('meta-form').addEventListener('input', () => {
    checkMeta();
    clearTimeout(metaTimer);
    metaTimer = setTimeout(() => refreshPreview(), 400);
    setStatus('');
  });

  $('save-to-site').addEventListener('click', onSave);
  $('revert-edit').addEventListener('click', () => {
    if (!editing) return;
    $('upload-abc').value = editing.original;
    fillMetaForm(editing.originalRaw);
    refreshPreview();
    setStatus(t('editor.reverted'), 'muted');
  });

  const copyAbc = async () => { try { await navigator.clipboard.writeText(currentAbc()); return true; } catch { return false; } };
  $('create-on-github').addEventListener('click', async () => {
    if (!checkName()) return;
    const copied = await copyAbc();
    if (editing) {
      // GitHub 的編輯頁不能預先填內容：先複製，打開後全選貼上
      window.open(`https://github.com/${site.repo}/edit/${site.branch}/scores/${currentName()}.abc`, '_blank', 'noopener');
      showToast(t(copied ? 'editor.pasteOnGitHub' : 'upload.tooLongNoCopy'));
      return;
    }
    const base = `https://github.com/${site.repo}/new/${site.branch}/scores?filename=${encodeURIComponent(`${currentName()}.abc`)}`;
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
  $('download-abc').addEventListener('click', () => {
    if (!currentAbc()) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([currentAbc()], { type: 'text/plain' }));
    a.download = `${currentName() || 'score'}.abc`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast(t('upload.downloaded'));
  });

  $('token-save').addEventListener('click', onTokenSave);
  $('token-input').addEventListener('keydown', e => { if (e.key === 'Enter') onTokenSave(); });
  $('token-clear').addEventListener('click', () => {
    setToken('');
    $('token-msg').className = 'small muted';
    $('token-msg').textContent = t('editor.tokenCleared');
    renderToken();
  });

  $('score-file').addEventListener('change', e => { const f = e.target.files[0]; if (f) convertFile(f); e.target.value = ''; });
  const zone = $('drop-zone');
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', e => {
    e.preventDefault();
    zone.classList.remove('over');
    const f = e.dataTransfer.files[0];
    if (f) convertFile(f);
  });

  // 有沒存的修改時離開頁面要提醒
  window.addEventListener('beforeunload', e => {
    if (isDirty()) { e.preventDefault(); e.returnValue = ''; }
  });
}
