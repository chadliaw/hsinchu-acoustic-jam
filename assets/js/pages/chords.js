// 吉他和弦頁：簡單（開放和弦、封閉和弦、三和弦轉位）、中等（開放七和弦、drop 2、drop 3）
import { initLayout, fetchJson } from '../ui.js';
import { t, esc } from '../i18n.js';
import { playMidi } from '../audio.js';
import {
  QUALITIES, TUNING, rootName, pretty, degreePc, degreeName, parseName,
  voicingOrder, placeVoicing, suggestFingers, fretsToMidi, chordSvg,
} from '../guitar-chords.js';
import { mod12 } from '../music.js';

initLayout('chords');

const $ = id => document.getElementById(id);
const SEVENTHS = ['maj7', '7', 'm7', 'm7b5', 'dim7', 'mmaj7'];
const LEVELS = ['easy', 'medium'];
const DOTS = ['finger', 'degree', 'note'];

// ===== 網址：?level=medium&root=5&q=m7&dots=degree =====
const p = new URLSearchParams(location.search);
const oneOf = (list, v) => (list.includes(v) ? v : list[0]);
const view = {
  level: oneOf(LEVELS, p.get('level')),
  root: mod12(parseInt(p.get('root'), 10) || 0),
  quality: oneOf(SEVENTHS, p.get('q')),
  dots: oneOf(DOTS, p.get('dots')),
};
function saveUrl() {
  const url = new URL(location.href);
  const set = (k, v, dflt) => (String(v) === String(dflt) ? url.searchParams.delete(k) : url.searchParams.set(k, v));
  set('level', view.level, 'easy');
  set('root', view.root, 0);
  set('q', view.quality, 'maj7');
  set('dots', view.dots, 'finger');
  history.replaceState(null, '', url);
}

let data = { open: { easy: [], medium: [] }, movable: [] };

/** 一張和弦卡片：點一下試聽 */
function card({ root, quality, frets, fingers, captions = [] }) {
  const { degrees, suffix } = QUALITIES[quality];
  const rootPc = parseName(root).rootPc;
  const degs = frets.map((f, s) => (f === null ? null : degrees.find(d => degreePc(rootPc, d) === mod12(TUNING[s] + f))));
  const labels = frets.map((f, s) => {
    if (f === null) return '';
    if (view.dots === 'finger') return f === 0 ? '' : String(fingers[s] || '');
    return view.dots === 'degree' ? pretty(degs[s] ?? '') : degreeName(root, degs[s] ?? '1');
  });
  const bass = degs.find(d => d !== null);
  const name = pretty(root) + suffix + (bass && bass !== '1' ? `/${degreeName(root, bass)}` : '');
  const text = frets.map(f => f ?? 'x').join(' ');
  return `<button class="chord-card" data-midi="${fretsToMidi(frets).join(' ')}" data-frets="${text}" aria-label="${esc(`${name}: ${text}`)}">
    <b${name.length > 9 ? ' class="long"' : ''}>${esc(name)}</b>${chordSvg({ frets, fingers, labels, roots: degs.map(d => d === '1') })}
    ${captions.map(c => `<span>${esc(c)}</span>`).join('')}</button>`;
}

const parseFrets = s => s.split(/\s+/).map(f => (f === 'x' ? null : Number(f)));
const grid = (cards, cols) => `<div class="chord-grid cols-${cols}">${cards.join('')}</div>`;
const section = (key, body) => `<section class="sec chord-sec"><h2>${t(`chords.${key}`)}</h2>
  <p class="muted small">${t(`chords.${key}Note`)}</p>${body}</section>`;

const openCards = list => grid(list.map(c => {
  const { root, quality } = parseName(c.name);
  return card({ root, quality, frets: parseFrets(c.frets), fingers: c.fingers.split(/\s+/).map(Number) });
}), 'auto');

/** 封閉和弦：第 1 格的指型整個往上移到選的根音 */
const barreCards = () => grid(data.movable.map(m => {
  const frets = parseFrets(m.frets);
  const s = 6 - m.root;
  const shift = mod12(view.root - (TUNING[s] + frets[s]));
  return card({
    root: rootName(view.root, m.quality), quality: m.quality,
    frets: frets.map(f => (f === null ? null : f + shift)),
    fingers: m.fingers.split(/\s+/).map(Number),
    captions: [t('chords.shape', { shape: m.shape, n: m.root })],
  });
}), 4);

/** 同一組弦上的所有轉位 */
function inversions(quality, type, strings) {
  const { degrees } = QUALITIES[quality];
  return grid(degrees.map((_, inv) => {
    const order = voicingOrder(degrees, type, inv);
    const frets = placeVoicing(view.root, order, strings);
    return card({
      root: rootName(view.root, quality), quality, frets, fingers: suggestFingers(frets),
      captions: [t(`chords.inv${inv}`), pretty(order.join(' '))],
    });
  }), degrees.length);
}
const stringSet = (strings, extra = '') => `<h3 class="chord-set">${extra}${t('chords.strings', { n: strings.map(s => 6 - s).join(' ') })}</h3>`;

const seg = (attr, items, on) => `<div class="chips">${items.map(([v, label]) =>
  `<button class="chip ${String(v) === String(on) ? 'is-on' : ''}" data-${attr}="${v}" aria-pressed="${String(v) === String(on)}">${label}</button>`).join('')}</div>`;

function rootPicker(quality) {
  const names = Array.from({ length: 12 }, (_, pc) => [pc, pretty(rootName(pc, quality))]);
  return `<div class="chord-picker"><span class="muted small">${t('chords.root')}</span>${seg('root', names, view.root)}</div>`;
}
const qualityPicker = () => `<div class="chord-picker"><span class="muted small">${t('chords.quality')}</span>${
  seg('quality', SEVENTHS.map(q => [q, QUALITIES[q].suffix]), view.quality)}</div>`;

function render() {
  $('chord-level').innerHTML = LEVELS.map(l =>
    `<button data-level="${l}" class="${l === view.level ? 'is-on' : ''}" aria-pressed="${l === view.level}">${t(`chords.level.${l}`)}</button>`).join('');
  $('chord-dots').innerHTML = `<span class="seg-label">${t('chords.dots')}</span>` + DOTS.map(d =>
    `<button data-dots="${d}" class="${d === view.dots ? 'is-on' : ''}" aria-pressed="${d === view.dots}">${t(`chords.dots.${d}`)}</button>`).join('');

  const TOP = [[3, 4, 5], [2, 3, 4]];
  $('chord-body').innerHTML = view.level === 'easy'
    ? section('open', openCards(data.open.easy))
      + `<div class="chord-movable">${rootPicker('maj')}</div>`
      + section('barre', barreCards())
      + section('triads', ['maj', 'm'].map(q => TOP.map(set =>
        stringSet(set, `${t(`chords.${q}`)} · `) + inversions(q, 'close', set)).join('')).join(''))
    : section('open7', openCards(data.open.medium))
      + `<div class="chord-movable">${rootPicker(view.quality)}${qualityPicker()}</div>`
      + section('drop2', [[2, 3, 4, 5], [1, 2, 3, 4], [0, 1, 2, 3]].map(set => stringSet(set) + inversions(view.quality, 'drop2', set)).join(''))
      + section('drop3', [[1, 3, 4, 5], [0, 2, 3, 4]].map(set => stringSet(set) + inversions(view.quality, 'drop3', set)).join(''));
}

document.addEventListener('click', e => {
  const play = e.target.closest('.chord-card');
  if (play) { playMidi(play.dataset.midi.split(' ').map(Number), { length: 2 }); return; }
  const b = e.target.closest('[data-level], [data-dots], [data-root], [data-quality]');
  if (!b) return;
  const { level, dots, root, quality } = b.dataset;
  if (level) view.level = level;
  if (dots) view.dots = dots;
  if (root) view.root = Number(root);
  if (quality) view.quality = quality;
  saveUrl();
  render();
  // 重畫後把鍵盤焦點放回剛才按的按鈕
  const [k, v] = Object.entries(b.dataset)[0];
  document.querySelector(`main [data-${k}="${v}"]`)?.focus({ preventScroll: true });
});

try {
  data = await fetchJson('data/chords.json');
  render();
} catch (err) {
  console.error(err);
  $('chord-body').innerHTML = `<p class="err">${esc(t('chords.loadFailed', { msg: err.message }))}</p>`;
}
