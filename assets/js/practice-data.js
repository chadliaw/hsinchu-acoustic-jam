// 練習曲（lick、音階模進、琶音…）的資料格式與載入。
// 每個練習就是 practice/ 裡的一個 .abc 檔；分類、風格、難度、說明寫在檔頭的註解行：
//   %type: lick
//   %style: Gypsy Jazz, Blues
//   %level: 2
//   %note: 中文說明
//   %note-en: English description
// ABCjs 會忽略 % 開頭的註解，所以這幾行不影響譜面。清單 data/practice.json 由 scripts/build-practice.ps1 自動產生。
import { parseKey, keyName } from './music.js';
import { fetchJson } from './ui.js';
import { lang, t } from './i18n.js';

/** 練習的分類（固定順序，列表依這個順序分組） */
export const TYPES = ['lick', 'scale', 'triads', 'sevenths', 'arpeggio', 'rhythm', 'technique', 'other'];
export const LEVELS = [1, 2, 3];

const META_KEYS = ['type', 'style', 'level', 'note', 'note-en'];
const META_LINE = /^%(type|style|level|note|note-en):[ \t]*(.*)$/;

/** 讀出檔頭的註解欄位 */
export function readMeta(abc) {
  const meta = {};
  for (const line of (abc || '').split(/\r?\n/)) {
    const m = META_LINE.exec(line.trim());
    if (m) meta[m[1]] = m[2].trim();
  }
  return meta;
}

/** 拿掉檔頭的註解欄位（編輯器裡只顯示譜，欄位放在表單） */
export function stripMeta(abc) {
  return (abc || '').split(/\r?\n/).filter(line => !META_LINE.test(line.trim())).join('\n');
}

/** 把欄位寫回 ABC：放在 T: 那行後面（沒有 T: 就放在 X: 後面或最前面） */
export function writeMeta(abc, meta) {
  const lines = stripMeta(abc).split('\n');
  const add = META_KEYS.filter(k => meta[k]).map(k => `%${k}: ${String(meta[k]).replace(/\s*\n\s*/g, ' ').trim()}`);
  let at = lines.findIndex(l => /^T:/.test(l));
  if (at === -1) at = lines.findIndex(l => /^X:/.test(l));
  lines.splice(at + 1, 0, ...add);
  return lines.join('\n');
}

const splitStyles = s => (s || '').split(/[,，、]/).map(x => x.trim()).filter(Boolean);
const field = (abc, f) => (new RegExp(`^${f}:\\s*(.+)$`, 'm').exec(abc) || [])[1]?.trim();

/** ABC → 網站用的練習物件 */
export function makeExercise(abc, entry = {}) {
  const meta = readMeta(abc);
  const k = parseKey(abc);
  const q = /^Q:\s*(?:\d+\/\d+=)?(\d+)/m.exec(abc);
  const level = parseInt(meta.level, 10);
  return {
    id: entry.id,
    file: entry.file,
    abc,
    title: field(abc, 'T') || entry.title || entry.id,
    type: TYPES.includes(meta.type) ? meta.type : 'other',
    styles: splitStyles(meta.style),
    level: LEVELS.includes(level) ? level : 0,
    note: (lang === 'en' && meta['note-en']) || meta.note || '',
    meta,
    bpm: (q ? parseInt(q[1], 10) : null) || 100,
    originalKey: keyName(k.tonic, k.minor),
    key: keyName(k.tonic, k.minor).replace(' major', '').replace(' minor', 'm'),
  };
}

const collator = new Intl.Collator(['en', 'zh-Hant'], { sensitivity: 'base', numeric: true });

/** 列表順序：分類 → 難度 → 名稱 */
export function sortExercises(list) {
  return [...list].sort((a, b) =>
    TYPES.indexOf(a.type) - TYPES.indexOf(b.type)
    || (a.level || 9) - (b.level || 9)
    || collator.compare(a.title, b.title));
}

/** 只讀清單（不下載譜檔），譜檔等要看那一個時才用 loadAbc() 下載 */
export async function loadExercises() {
  const index = await fetchJson('data/practice.json');
  return sortExercises((index.practice || []).map(e => ({
    ...makeExercise('', e),
    abc: null,
    title: e.title || e.id,
    type: TYPES.includes(e.type) ? e.type : 'other',
    styles: splitStyles(e.style),
    level: LEVELS.includes(e.level) ? e.level : 0,
    key: e.key || '',
    bpm: e.bpm || 100,
    entry: e,
  })));
}

export async function loadAbc(ex) {
  if (ex.abc) return ex;
  const res = await fetch(ex.file, { cache: 'no-cache' });
  if (!res.ok) throw new Error(t('common.loadFailed', { path: ex.file, status: res.status }));
  Object.assign(ex, makeExercise(await res.text(), ex.entry));
  return ex;
}
