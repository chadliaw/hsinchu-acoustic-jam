// 載入曲庫：data/scores.json（自動產生的檔案清單）＋ data/songs.json（選填的補充資訊）
// 譜檔一律是 scores/ 裡的 .abc（MXL 請先用樂譜頁的「新增樂譜」轉成 ABC）。
import { parseKey, keyName } from './music.js';
import { fetchJson } from './ui.js';
import { pick, t } from './i18n.js';

async function fetchOk(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(t('common.loadFailed', { path, status: res.status }));
  return res;
}

/** 把 ABC 與補充資訊合併成網站使用的曲目物件 */
export function makeSong(abc, entry = {}, rawMeta = {}) {
  const meta = pick(rawMeta) ?? {};
  const k = parseKey(abc);
  const field = f => (new RegExp(`^${f}:\\s*(.+)$`, 'm').exec(abc) || [])[1]?.trim();
  const q = /^Q:\s*(?:\d+\/\d+=)?(\d+)/m.exec(abc);
  return {
    id: entry.id,
    file: entry.file,
    abc,
    title: meta.title || field('T') || entry.title || entry.id,
    subtitle: meta.subtitle || field('C') || '',
    genre: meta.genre || '',
    bpm: meta.bpm || (q ? parseInt(q[1], 10) : null) || entry.bpm || 100,
    feel: meta.feel || 'strum',
    reference: meta.reference || '',
    compingTip: meta.compingTip || '',
    soloTip: meta.soloTip || '',
    originalKey: keyName(k.tonic, k.minor),
    key: keyName(k.tonic, k.minor).replace(' major', '').replace(' minor', 'm'),
  };
}

// 依字母排序（大小寫不分、數字照大小：2 在 12 前面）
const collator = new Intl.Collator(['en', 'zh-Hant'], { sensitivity: 'base', numeric: true });
export const compareText = (a, b) => collator.compare(a || '', b || '');

/**
 * 曲目列表的順序：本期曲目 → 依曲風分組（曲風 A–Z，沒填曲風的排最後）；每組裡依曲名 A–Z。
 * state.songs 就照這個順序，列表上的分組（score.js renderTabs）也是。
 */
export function sortSongs(songs) {
  const groupRank = s => (s.inSetlist ? 0 : s.genre ? 1 : 2);
  return [...songs].sort((a, b) =>
    groupRank(a) - groupRank(b)
    || (groupRank(a) === 1 ? compareText(a.genre, b.genre) : 0)
    || compareText(a.title, b.title));
}

/**
 * 只讀曲目清單，不下載譜檔：曲名、曲風、速度都在 scores.json / songs.json 裡，
 * 足夠先畫出曲目分頁。譜檔等真的要看那一首時才用 ensureAbc() 載入。
 */
export async function loadData() {
  const [index, event, extra] = await Promise.all([
    fetchJson('data/scores.json'),
    fetchJson('data/event.json'),
    fetchJson('data/songs.json').catch(() => ({ songs: [] })),
  ]);
  const metaById = Object.fromEntries((extra.songs || []).map(s => [s.id, s]));

  const songs = index.scores.map(entry => {
    const rawMeta = metaById[entry.id] ?? {};
    const meta = pick(rawMeta) ?? {};
    return {
      id: entry.id,
      file: entry.file,
      abc: null, // 尚未載入
      title: meta.title || entry.title || entry.id,
      genre: meta.genre || '',
      bpm: meta.bpm || entry.bpm || 100,
      key: entry.key || '',            // 曲目列表上顯示的調性，例如 Am、Eb
      inSetlist: event.setlist.includes(entry.id),
      entry,
      rawMeta,
    };
  });

  return { songs: sortSongs(songs), event };
}

// 同一首只下載、轉換一次；同時點兩下也只會跑一次
const pending = new Map();

/** 確保這首歌的譜已經載入並轉成 ABC，完成後直接把資料補進同一個物件 */
export function ensureAbc(song) {
  if (song.abc) return Promise.resolve(song);
  if (!pending.has(song.id)) {
    pending.set(song.id, (async () => {
      const res = await fetchOk(song.file);
      const abc = await res.text();
      return Object.assign(song, makeSong(abc, song.entry, song.rawMeta));
    })().finally(() => pending.delete(song.id)));
  }
  return pending.get(song.id);
}
