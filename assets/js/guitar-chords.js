// 吉他和弦：依音程算出按法（三和弦轉位、drop 2、drop 3）、建議指法、畫和弦圖。
// 弦的索引 0 = 第 6 弦（最粗的 E），5 = 第 1 弦。
import { mod12 } from './music.js';

export const TUNING = [40, 45, 50, 55, 59, 64];

const SEMITONES = { 1: 0, b3: 3, 3: 4, b5: 6, 5: 7, bb7: 9, b7: 10, 7: 11 };

export const QUALITIES = {
  maj: { suffix: '', degrees: ['1', '3', '5'] },
  m: { suffix: 'm', degrees: ['1', 'b3', '5'], minor: true },
  maj7: { suffix: 'maj7', degrees: ['1', '3', '5', '7'] },
  7: { suffix: '7', degrees: ['1', '3', '5', 'b7'] },
  m7: { suffix: 'm7', degrees: ['1', 'b3', '5', 'b7'], minor: true },
  m7b5: { suffix: 'm7♭5', degrees: ['1', 'b3', 'b5', 'b7'], minor: true },
  dim7: { suffix: 'dim7', degrees: ['1', 'b3', 'b5', 'bb7'], minor: true },
  mmaj7: { suffix: 'm(maj7)', degrees: ['1', 'b3', '5', '7'], minor: true },
};

const LETTERS = 'CDEFGAB';
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const MAJOR_ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR_ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];

export const pretty = s => s.replace(/b/g, '♭').replace(/#/g, '♯');
/** 根音的寫法：大調類用 D♭、A♭，小調類用 C♯、G♯ */
export const rootName = (pc, quality) => (QUALITIES[quality]?.minor ? MINOR_ROOTS : MAJOR_ROOTS)[mod12(pc)];
export const degreePc = (rootPc, degree) => mod12(rootPc + SEMITONES[degree]);

/** 級數 → 音名，字母依級數決定（C 的 ♭3 是 E♭，不是 D♯） */
export function degreeName(root, degree) {
  const li = LETTERS.indexOf(root[0]);
  const rootPc = LETTER_PC[li] + (root[1] === '#' ? 1 : root[1] === 'b' ? -1 : 0);
  const letter = (li + Number(degree.replace(/b/g, '')) - 1) % 7;
  let acc = mod12(rootPc + SEMITONES[degree] - LETTER_PC[letter]);
  if (acc > 6) acc -= 12;
  return LETTERS[letter] + (acc > 0 ? '♯'.repeat(acc) : '♭'.repeat(-acc));
}

/** 解析 "Am7" 這類固定按法的名稱 */
export function parseName(name) {
  const m = /^([A-G][#b]?)(.*)$/.exec(name);
  const quality = Object.keys(QUALITIES).find(q => QUALITIES[q].suffix === pretty(m[2])) ?? 'maj';
  const root = m[1];
  return { root, quality, rootPc: mod12(LETTER_PC[LETTERS.indexOf(root[0])] + (root[1] === '#' ? 1 : root[1] === 'b' ? -1 : 0)) };
}

/** 由低到高的級數順序。inv = 最低音是和弦的第幾個音（0 原位、1 第一轉位…） */
export function voicingOrder(degrees, type, inv) {
  const steps = { close: [0, 1, 2], drop2: [0, 2, 3, 1], drop3: [0, 3, 1, 2] }[type];
  return steps.map(s => degrees[(inv + s) % degrees.length]);
}

/** 把級數順序放到指定的弦上，取最低的把位 */
export function placeVoicing(rootPc, order, strings) {
  let prev = TUNING[strings[0]] - 1;
  const midi = order.map(d => {
    const pc = degreePc(rootPc, d);
    prev += 1;
    while (mod12(prev) !== pc) prev += 1;
    return prev;
  });
  let frets = midi.map((m, i) => m - TUNING[strings[i]]);
  if (frets.some(f => f < 0)) frets = frets.map(f => f + 12);
  const out = Array(6).fill(null);
  strings.forEach((s, i) => { out[s] = frets[i]; });
  return out;
}

/** 建議指法：低格用食指、每一格一根手指；最低那一格有好幾個音、手指又不夠用時食指橫按 */
export function suggestFingers(frets) {
  const notes = frets.map((fret, s) => ({ fret, s })).filter(n => n.fret > 0)
    .sort((a, b) => a.fret - b.fret || a.s - b.s);
  const out = Array(6).fill(0);
  if (!notes.length) return out;
  const min = notes[0].fret;
  const low = notes.filter(n => n.fret === min);
  const rest = notes.filter(n => n.fret !== min);
  const bass = frets.findIndex(f => f !== null);
  const skipped = low[0].s === bass && frets[bass + 1] === null; // drop 3：低音和其他弦隔著一條不彈的弦
  if (skipped && low.length === 4) { out[bass] = 2; low.slice(1).forEach(n => { out[n.s] = 3; }); return out; }
  if (skipped && low.length === 2 && rest.length === 2 && rest.every(n => n.fret === min + 1)) {
    out[low[1].s] = 1; out[low[0].s] = 2; out[rest[0].s] = 3; out[rest[1].s] = 4;
    return out;
  }
  const triad = notes.length <= 3;
  const barre = low.length >= 3 || (low.length === 2 && (triad || rest.some(n => n.fret - min >= 2)));
  let used = 0;
  const seq = barre ? rest : notes;
  if (barre) { low.forEach(n => { out[n.s] = 1; }); used = 1; }
  seq.forEach((n, i) => {
    const left = seq.length - 1 - i;
    used = Math.min(4 - left, Math.max(used + 1, n.fret - min + 1));
    out[n.s] = used;
  });
  return out;
}

export const fretsToMidi = frets => frets.map((f, s) => (f === null ? null : TUNING[s] + f)).filter(m => m !== null);

/** 和弦圖 SVG。labels：每條弦圓點上的字；roots：哪幾條弦是根音（紅色） */
export function chordSvg({ frets, fingers, labels, roots }) {
  const X0 = 26, DX = 17, Y0 = 30, DY = 23;
  const pressed = frets.filter(f => f > 0);
  const max = Math.max(...pressed, 0);
  const base = max <= 4 ? 1 : Math.min(...pressed);
  const rows = Math.max(4, max - base + 1);
  const x = s => X0 + s * DX;
  const y = f => Y0 + (f - base + 0.5) * DY;
  const bottom = Y0 + rows * DY;
  const wide = label => (label.length > 1 ? ' cd-wide' : '');
  let out = '';
  for (let i = 0; i <= rows; i++) out += `<line x1="${x(0)}" x2="${x(5)}" y1="${Y0 + i * DY}" y2="${Y0 + i * DY}" class="cd-line"/>`;
  for (let s = 0; s < 6; s++) out += `<line x1="${x(s)}" x2="${x(s)}" y1="${Y0}" y2="${bottom}" class="cd-line"/>`;
  if (base === 1) out += `<line x1="${x(0) - 1}" x2="${x(5) + 1}" y1="${Y0 - 1.5}" y2="${Y0 - 1.5}" class="cd-nut"/>`;
  else out += `<text x="${x(0) - 13}" y="${y(base)}" class="cd-fret">${base}</text>`;
  // 橫按：同一根手指按住同一格的好幾條弦
  for (let f = 1; f <= 4; f++) {
    const on = frets.map((fr, s) => ({ fr, s })).filter(n => n.fr > 0 && fingers[n.s] === f);
    if (on.length > 1) out += `<line x1="${x(on[0].s)}" x2="${x(on[on.length - 1].s)}" y1="${y(on[0].fr)}" y2="${y(on[0].fr)}" class="cd-barre"/>`;
  }
  frets.forEach((f, s) => {
    if (f === null) { out += `<text x="${x(s)}" y="${Y0 - 13}" class="cd-mute">×</text>`; return; }
    const cls = roots[s] ? ' is-root' : '';
    if (f === 0) {
      out += `<circle cx="${x(s)}" cy="${Y0 - 13}" r="${labels[s] ? 8 : 4.5}" class="cd-open${cls}"/>`;
      if (labels[s]) out += `<text x="${x(s)}" y="${Y0 - 13}" class="cd-open-text${cls}${wide(labels[s])}">${labels[s]}</text>`;
      return;
    }
    out += `<circle cx="${x(s)}" cy="${y(f)}" r="8.3" class="cd-dot${cls}"/><text x="${x(s)}" y="${y(f)}" class="cd-text${wide(labels[s])}">${labels[s]}</text>`;
  });
  return `<svg viewBox="0 0 122 ${bottom + 6}" aria-hidden="true">${out}</svg>`;
}
