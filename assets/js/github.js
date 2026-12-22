// 從網站直接存檔到 GitHub（樂譜頁、練習頁共用）。
// 網站是純靜態的，存檔用 GitHub 的 Contents API；每位編輯者在自己的瀏覽器裡放一把
// 只能改這個 repo 內容的金鑰（fine-grained personal access token），金鑰不會出現在網站程式裡。
import { fetchJson } from './ui.js';
import { t, esc } from './i18n.js';

const TOKEN_KEY = 'hsj-gh-token';

let site = { repo: 'chadliaw/hsinchu-acoustic-jam', branch: 'main' };
const siteReady = fetchJson('data/site.json').then(s => { site = s; }).catch(() => {});
/** data/site.json：repo 名稱與分支 */
export const getSite = () => site;

// ===== 小工具 =====
export const sameText = (a, b) => (a || '').replace(/\r/g, '').trimEnd() === (b || '').replace(/\r/g, '').trimEnd();
const toBase64 = s => { let bin = ''; new TextEncoder().encode(s).forEach(b => { bin += String.fromCharCode(b); }); return btoa(bin); };
const fromBase64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));

/** 檔名：英文小寫、數字、連字號 */
export const VALID_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** 標題 → 建議檔名 */
export const slugify = s => (s || '').toLowerCase()
  .replace(/\(.*?\)|\[.*?\]/g, ' ')
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// ===== 金鑰 =====
export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } };
const setToken = v => { try { v ? localStorage.setItem(TOKEN_KEY, v) : localStorage.removeItem(TOKEN_KEY); } catch { /* 無痕模式 */ } };
export const hasToken = () => !!getToken();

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
export async function getFile(path) {
  await siteReady;
  const res = await fetch(`${api(`/contents/${path}`)}?ref=${encodeURIComponent(site.branch)}`, { headers: ghHeaders(getToken()), cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(await ghError(res));
  const file = await res.json();
  return { sha: file.sha, text: file.content ? fromBase64(file.content) : '' };
}

/** 寫入（新增或覆蓋）一個檔案，回傳 GitHub 的結果（含這次 commit 的連結） */
export async function putFile(path, text, sha, message) {
  await siteReady;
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

/**
 * 存一個文字檔，並防止蓋掉別人的修改：
 * - isNew：GitHub 上已經有同名檔案就不存。
 * - original：打開編輯器時的內容；GitHub 上的版本跟它不同（有人改過）就不存。
 */
export async function saveTextFile({ path, text, isNew, original, message }) {
  const cur = await getFile(path);
  if (cur) {
    if (isNew) throw new Error(t('editor.errExists', { name: path }));
    if (original != null && !sameText(cur.text, original)) throw new Error(t('editor.errChanged'));
  } else if (!isNew) {
    throw new Error(t('editor.errMissing', { path }));
  }
  return putFile(path, text, cur?.sha, message || `${isNew ? 'Add' : 'Update'} ${path} from the website`);
}

/** 存檔結果裡的「看這次的修改」連結 */
export const commitLink = r => (r?.commit?.html_url
  ? ` <a href="${esc(r.commit.html_url)}" target="_blank" rel="noopener noreferrer">${t('editor.viewCommit')}</a>` : '');

// ===== 金鑰設定區塊（「網站存檔設定」） =====
let onTokenChange = () => {};

function renderTokenBox() {
  const has = hasToken();
  const state = document.getElementById('token-state');
  if (!state) return;
  state.textContent = has ? t('editor.tokenSet') : t('editor.tokenNotSet');
  state.className = has ? 'ok' : 'muted';
  document.getElementById('token-steps').innerHTML = t('editor.tokenSteps', { repo: esc(site.repo.split('/')[1] || site.repo) });
}

/** 打開金鑰設定區塊並捲過去（按「儲存」但還沒設定金鑰時） */
export function revealTokenBox() {
  const box = document.getElementById('token-box');
  if (!box) return;
  box.open = true;
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/** 在 container 裡放金鑰設定區塊；金鑰設定或移除後呼叫 onChange（例如更新「儲存」按鈕的字） */
export function mountTokenBox(container, onChange = () => {}) {
  onTokenChange = onChange;
  container.innerHTML = `
    <details id="token-box" class="token-box">
      <summary><span>${t('editor.tokenTitle')}</span> <span id="token-state" class="muted"></span></summary>
      <p class="small">${t('editor.tokenWhy')}</p>
      <ol id="token-steps" class="steps small"></ol>
      <div class="token-row">
        <input id="token-input" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…">
        <button id="token-save" class="btn sm">${t('editor.tokenSave')}</button>
        <button id="token-clear" class="btn sm">${t('editor.tokenClear')}</button>
      </div>
      <p id="token-msg" class="small"></p>
      <p class="small muted">${t('editor.tokenNote')}</p>
    </details>`;
  const $ = id => document.getElementById(id);
  const msg = (text, cls) => { $('token-msg').className = `small ${cls}`; $('token-msg').textContent = text; };

  async function save() {
    const value = $('token-input').value.trim();
    if (!value) return;
    msg(t('editor.tokenChecking'), 'muted');
    try {
      await siteReady;
      const res = await fetch(api(''), { headers: ghHeaders(value), cache: 'no-store' });
      if (!res.ok) throw new Error(await ghError(res));
      setToken(value);
      $('token-input').value = '';
      msg(`✓ ${t('editor.tokenOk')}`, 'ok');
      renderTokenBox();
      onTokenChange();
    } catch (err) {
      msg(`✗ ${err.message || t('editor.errNetwork')}`, 'err');
    }
  }
  $('token-save').addEventListener('click', save);
  $('token-input').addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
  $('token-clear').addEventListener('click', () => {
    setToken('');
    msg(t('editor.tokenCleared'), 'muted');
    renderTokenBox();
    onTokenChange();
  });
  renderTokenBox();
  siteReady.then(renderTokenBox);
}
