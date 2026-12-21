// 音階查詢：選主音與音階 → 正確拼法的音名、級數、鍵盤圖、吉他指板圖、試聽。
import { SCALES, ROOTS, spellScale, rootPc, intervalName, scaleText } from '../theory.js';
import { getAudioContext, pluck } from '../audio.js';
import { mod12 } from '../music.js';
import { t } from '../i18n.js';

const GUITAR = [64, 59, 55, 50, 45, 40]; // 一弦到六弦：E4 B3 G3 D3 A2 E2
const STRING_NAMES = ['E', 'B', 'G', 'D', 'A', 'E'];
const FRETS = 15;
const INK = '#1d1b19', PAPER = '#f3efe6', MARK = '#b0412a', FAINT = '#7d766a';

const prettyRoot = r => r.replace('#', '♯').replace(/^([A-G])b/, '$1♭');
const prettyDeg = d => d.replace('b', '♭').replace('#', '♯');

export function initScaleFinder(root) {
  let rootName = 'A';
  let scaleId = 'harmonic-minor';
  let labelMode = 'name'; // 'name' | 'degree'

  const scales = SCALES.map(scaleText);
  const groups = [...new Set(scales.map(s => s.group))];
  root.innerHTML = `
    <div class="sf-controls">
      <label>${t('sf.root')}
        <select data-sf-root>${ROOTS.map(r => `<option value="${r}">${prettyRoot(r)}</option>`).join('')}</select>
      </label>
      <label style="flex:1;min-width:14rem">${t('sf.scale')}
        <select data-sf-scale>
          ${groups.map(g => `<optgroup label="${g}">${scales.filter(s => s.group === g).map(s => `<option value="${s.id}">${s.name}</option>`).join('')}</optgroup>`).join('')}
        </select>
      </label>
      <div class="seg">
        <button data-sf-label="name">${t('sf.names')}</button>
        <button data-sf-label="degree">${t('sf.degrees')}</button>
      </div>
      <button data-sf-play class="btn solid">▶ ${t('sf.play')}</button>
    </div>
    <div data-sf-out></div>`;

  const out = root.querySelector('[data-sf-out]');
  root.querySelector('[data-sf-root]').value = rootName;
  root.querySelector('[data-sf-scale]').value = scaleId;

  function current() {
    const scale = scales.find(s => s.id === scaleId);
    return { scale, notes: spellScale(rootName, scale), rPc: rootPc(rootName) };
  }

  const label = n => (labelMode === 'degree' ? prettyDeg(n.degree) : n.name);

  // 音階內的音用圓點標在琴鍵上：主音紅色、其他黑色
  function keyboardSvg(notes, rPc) {
    const inScale = new Map(notes.map(n => [n.pc, n]));
    const whitePcs = [0, 2, 4, 5, 7, 9, 11];
    const blackPcs = { 1: 0, 3: 1, 6: 3, 8: 4, 10: 5 }; // 黑鍵 → 左邊白鍵索引
    const W = 28, H = 120, BH = H * 0.6, octaves = 2;
    let whites = '', blacks = '', dots = '';
    const dot = (cx, cy, n, onBlack) => {
      const isRoot = n.pc === rPc;
      const fill = isRoot ? MARK : onBlack ? PAPER : INK;
      const txt = isRoot || !onBlack ? PAPER : INK;
      return `<circle cx="${cx}" cy="${cy}" r="10" fill="${fill}"/><text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" font-family="Kalam, serif" font-size="10" font-weight="700" fill="${txt}">${label(n)}</text>`;
    };
    for (let o = 0; o < octaves; o++) {
      whitePcs.forEach((pc, i) => {
        const x = (o * 7 + i) * W;
        whites += `<rect x="${x}" y="0" width="${W}" height="${H}" fill="#fffdf8" stroke="${INK}"/>`;
        const n = inScale.get(pc);
        if (n) dots += dot(x + W / 2, H - 16, n, false);
      });
      Object.entries(blackPcs).forEach(([pc, wi]) => {
        pc = Number(pc);
        const x = (o * 7 + wi + 1) * W - 9;
        blacks += `<rect x="${x}" y="0" width="18" height="${BH}" fill="${INK}"/>`;
        const n = inScale.get(pc);
        if (n) dots += dot(x + 9, BH - 14, n, true);
      });
    }
    return `<svg viewBox="-1 -1 ${W * 7 * octaves + 2} ${H + 2}" style="width:100%;max-width:560px;display:block">${whites}${blacks}${dots}</svg>`;
  }

  function fretboardSvg(notes, rPc) {
    const inScale = new Map(notes.map(n => [n.pc, n]));
    const FW = 46, SH = 22, PAD = 26;
    const width = PAD + FW * (FRETS + 1), height = SH * 6 + 22;
    let s = '';
    // 品格線與記號
    for (let f = 0; f <= FRETS + 1; f++) {
      const x = PAD + f * FW;
      s += `<line x1="${x}" y1="${SH / 2}" x2="${x}" y2="${SH * 5.5}" stroke="${INK}" stroke-opacity="${f === 1 ? 1 : 0.3}" stroke-width="${f === 1 ? 4 : 1}"/>`;
    }
    GUITAR.forEach((open, si) => {
      const y = SH / 2 + si * SH;
      s += `<line x1="${PAD}" y1="${y}" x2="${width}" y2="${y}" stroke="${INK}" stroke-opacity="0.75" stroke-width="${0.8 + si * 0.3}"/>`;
      s += `<text x="8" y="${y}" dominant-baseline="central" font-family="Kalam, serif" font-size="11" fill="${FAINT}">${STRING_NAMES[si]}</text>`;
      for (let f = 0; f <= FRETS; f++) {
        const pc = mod12(open + f);
        const n = inScale.get(pc);
        if (!n) continue;
        const cx = f === 0 ? PAD + FW / 2 - 4 : PAD + f * FW + FW / 2;
        const isRoot = pc === rPc;
        const open0 = f === 0 && !isRoot;
        s += `<g data-midi="${open + f}">
          <circle cx="${cx}" cy="${y}" r="9.5" fill="${isRoot ? MARK : open0 ? PAPER : INK}" stroke="${open0 ? INK : 'none'}"/>
          <text x="${cx}" y="${y}" text-anchor="middle" dominant-baseline="central" font-family="Kalam, serif" font-size="9" font-weight="700" fill="${open0 ? INK : PAPER}" pointer-events="none">${label(n)}</text>
        </g>`;
      }
    });
    for (let f = 1; f <= FRETS; f++) {
      if ([3, 5, 7, 9, 12, 15].includes(f)) s += `<text x="${PAD + f * FW + FW / 2}" y="${height}" text-anchor="middle" font-family="Kalam, serif" font-size="11" fill="${FAINT}">${f}</text>`;
    }
    return `<svg viewBox="0 0 ${width} ${height + 4}">${s}</svg>`;
  }

  function render() {
    const { scale, notes, rPc } = current();
    root.querySelectorAll('[data-sf-label]').forEach(b => b.classList.toggle('is-on', b.dataset.sfLabel === labelMode));
    out.innerHTML = `
      <div class="notes">
        ${notes.map(n => `<div class="${n.pc === rPc ? 'root' : ''}" title="${intervalName(n.degree)}"><b>${n.name}</b><span>${prettyDeg(n.degree)}</span></div>`).join('')}
      </div>
      <div class="cols-2" style="margin-bottom:22px">
        <div><p class="label">${t('sf.chords')}</p><p style="margin:0"><span class="hand" style="font-size:18px">${prettyRoot(rootName)}</span> ${scale.chords}</p></div>
        <div><p class="label">${t('sf.tip')}</p><p style="margin:0">${scale.tip}</p></div>
      </div>
      <p class="label">${t('sf.keyboard')}</p>
      <div style="margin-bottom:22px">${keyboardSvg(notes, rPc)}</div>
      <p class="label">${t('sf.fretboard')}</p>
      <div class="scroll-x fretboard" data-sf-fretboard>${fretboardSvg(notes, rPc)}</div>`;
  }

  async function playScale() {
    const { notes, rPc } = current();
    const base = 57 + mod12(rPc - 9); // 從 A3 ~ G#4 之間的主音開始
    const up = notes.map(n => base + n.semis);
    const seq = [...up, base + 12, ...up.slice().reverse()];
    const ac = await getAudioContext();
    const t0 = ac.currentTime + 0.05;
    seq.forEach((m, i) => pluck(ac, t0 + i * 0.22, m, 1, 0.35));
  }

  root.querySelector('[data-sf-root]').addEventListener('change', e => { rootName = e.target.value; render(); });
  root.querySelector('[data-sf-scale]').addEventListener('change', e => { scaleId = e.target.value; render(); });
  root.querySelectorAll('[data-sf-label]').forEach(b => b.addEventListener('click', () => { labelMode = b.dataset.sfLabel; render(); }));
  root.querySelector('[data-sf-play]').addEventListener('click', playScale);
  out.addEventListener('click', async e => {
    const g = e.target.closest('[data-midi]');
    if (!g) return;
    const ac = await getAudioContext();
    pluck(ac, ac.currentTime + 0.02, parseInt(g.dataset.midi, 10), 1, 0.8);
  });

  render();
}
