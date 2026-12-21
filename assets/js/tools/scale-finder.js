// 音階查詢：選主音與音階 → 正確拼法的音名、級數、鍵盤圖、吉他指板圖、試聽。
import { SCALES, ROOTS, spellScale, rootPc, intervalName } from '../theory.js';
import { getAudioContext, pluck } from '../audio.js';
import { mod12 } from '../music.js';

const GUITAR = [64, 59, 55, 50, 45, 40]; // 一弦到六弦：E4 B3 G3 D3 A2 E2
const STRING_NAMES = ['E', 'B', 'G', 'D', 'A', 'E'];
const FRETS = 15;

export function initScaleFinder(root) {
  let rootName = 'A';
  let scaleId = 'harmonic-minor';
  let labelMode = 'name'; // 'name' | 'degree'

  const groups = [...new Set(SCALES.map(s => s.group))];
  root.innerHTML = `
    <div class="flex flex-wrap items-end gap-3 mb-5">
      <label class="text-xs font-semibold text-espresso/70">主音
        <select data-sf-root class="block mt-1 bg-parchment border border-espresso/15 rounded-xl px-3 py-2 text-sm font-bold">
          ${ROOTS.map(r => `<option value="${r}">${r.replace('#', '♯').replace(/^([A-G])b/, '$1♭')}</option>`).join('')}
        </select>
      </label>
      <label class="text-xs font-semibold text-espresso/70 flex-1 min-w-[14rem]">音階
        <select data-sf-scale class="block w-full mt-1 bg-parchment border border-espresso/15 rounded-xl px-3 py-2 text-sm font-bold">
          ${groups.map(g => `<optgroup label="${g}">${SCALES.filter(s => s.group === g).map(s => `<option value="${s.id}">${s.name}</option>`).join('')}</optgroup>`).join('')}
        </select>
      </label>
      <div class="flex bg-cream rounded-xl p-1 border border-espresso/15">
        <button data-sf-label="name" class="px-3 py-1.5 rounded-lg text-xs font-bold">音名</button>
        <button data-sf-label="degree" class="px-3 py-1.5 rounded-lg text-xs font-bold">級數</button>
      </div>
      <button data-sf-play class="px-5 py-2.5 rounded-full bg-wood hover:bg-wood-dark text-cream text-sm font-semibold shadow-sm">▶ 上下行試聽</button>
    </div>
    <div data-sf-out></div>`;

  const out = root.querySelector('[data-sf-out]');
  root.querySelector('[data-sf-root]').value = rootName;
  root.querySelector('[data-sf-scale]').value = scaleId;

  function current() {
    const scale = SCALES.find(s => s.id === scaleId);
    return { scale, notes: spellScale(rootName, scale), rPc: rootPc(rootName) };
  }

  function keyboardSvg(notes, rPc) {
    const inScale = new Map(notes.map(n => [n.pc, n]));
    const whitePcs = [0, 2, 4, 5, 7, 9, 11];
    const blackPcs = { 1: 0, 3: 1, 6: 3, 8: 4, 10: 5 }; // 黑鍵 → 左邊白鍵索引
    const W = 28, H = 110, octaves = 2;
    let whites = '', blacks = '';
    for (let o = 0; o < octaves; o++) {
      whitePcs.forEach((pc, i) => {
        const x = (o * 7 + i) * W;
        const n = inScale.get(pc);
        const fill = n ? (pc === rPc ? '#8B5E3C' : '#3F6051') : '#FFFFFF';
        whites += `<rect x="${x}" y="0" width="${W}" height="${H}" fill="${fill}" stroke="#2C221E33" rx="3"/>`;
        if (n) whites += `<text x="${x + W / 2}" y="${H - 10}" text-anchor="middle" font-size="10" font-weight="700" fill="#FAF7F2">${label(n)}</text>`;
      });
      Object.entries(blackPcs).forEach(([pc, wi]) => {
        pc = Number(pc);
        const x = (o * 7 + wi + 1) * W - 9;
        const n = inScale.get(pc);
        const fill = n ? (pc === rPc ? '#8B5E3C' : '#3F6051') : '#2C221E';
        blacks += `<rect x="${x}" y="0" width="18" height="${H * 0.62}" fill="${fill}" stroke="#2C221E" rx="2"/>`;
        if (n) blacks += `<text x="${x + 9}" y="${H * 0.62 - 7}" text-anchor="middle" font-size="8" font-weight="700" fill="#FAF7F2">${label(n)}</text>`;
      });
    }
    return `<svg viewBox="0 0 ${W * 7 * octaves} ${H}" class="w-full max-w-xl">${whites}${blacks}</svg>`;
  }

  function fretboardSvg(notes, rPc) {
    const inScale = new Map(notes.map(n => [n.pc, n]));
    const FW = 46, SH = 22, PAD = 26;
    const width = PAD + FW * (FRETS + 1), height = SH * 6 + 22;
    let s = '';
    // 品格線與記號
    for (let f = 0; f <= FRETS + 1; f++) {
      const x = PAD + f * FW;
      s += `<line x1="${x}" y1="${SH / 2}" x2="${x}" y2="${SH * 5.5}" stroke="#2C221E" stroke-opacity="${f === 1 ? 0.9 : 0.2}" stroke-width="${f === 1 ? 4 : 1.5}"/>`;
    }
    GUITAR.forEach((open, si) => {
      const y = SH / 2 + si * SH;
      s += `<line x1="${PAD}" y1="${y}" x2="${width}" y2="${y}" stroke="#8B5E3C" stroke-opacity="0.6" stroke-width="${1 + si * 0.35}"/>`;
      s += `<text x="8" y="${y}" dominant-baseline="central" font-size="10" fill="#2C221E99">${STRING_NAMES[si]}</text>`;
      for (let f = 0; f <= FRETS; f++) {
        const pc = mod12(open + f);
        const n = inScale.get(pc);
        if (!n) continue;
        const cx = f === 0 ? PAD + FW / 2 - 4 : PAD + f * FW + FW / 2;
        const isRoot = pc === rPc;
        s += `<g data-midi="${open + f}" class="cursor-pointer">
          <circle cx="${cx}" cy="${y}" r="9.5" fill="${isRoot ? '#8B5E3C' : f === 0 ? '#FAF7F2' : '#3F6051'}" stroke="${f === 0 ? '#3F6051' : 'none'}"/>
          <text x="${cx}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="8.5" font-weight="700" fill="${f === 0 && !isRoot ? '#3F6051' : '#FAF7F2'}" pointer-events="none">${label(n)}</text>
        </g>`;
      }
    });
    for (let f = 1; f <= FRETS; f++) {
      if ([3, 5, 7, 9, 12, 15].includes(f)) s += `<text x="${PAD + f * FW + FW / 2}" y="${height}" text-anchor="middle" font-size="9" fill="#2C221E77">${f}</text>`;
    }
    return `<svg viewBox="0 0 ${width} ${height + 4}" class="min-w-[640px] w-full">${s}</svg>`;
  }

  const label = n => (labelMode === 'degree' ? n.degree.replace('b', '♭').replace('#', '♯') : n.name);

  function render() {
    const { scale, notes, rPc } = current();
    root.querySelectorAll('[data-sf-label]').forEach(b => {
      b.className = `px-3 py-1.5 rounded-lg text-xs font-bold ${b.dataset.sfLabel === labelMode ? 'bg-forest text-cream' : 'text-espresso/70 hover:bg-parchment'}`;
    });
    out.innerHTML = `
      <div class="flex flex-wrap gap-2 mb-4">
        ${notes.map(n => `
          <div class="rounded-xl px-3 py-2 text-center min-w-[3.5rem] ${n.pc === rPc ? 'bg-wood text-cream' : 'bg-cream border border-espresso/15'}" title="${intervalName(n.degree)}">
            <div class="text-base font-bold">${n.name}</div>
            <div class="text-[11px] opacity-75">${n.degree.replace('b', '♭').replace('#', '♯')}</div>
          </div>`).join('')}
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 mb-5 text-sm">
        <div class="bg-parchment/70 rounded-2xl p-3.5"><span class="text-xs font-bold text-wood">適用和弦</span><p class="mt-1">${rootName.replace('#', '♯').replace(/^([A-G])b/, '$1♭')} ${scale.chords}</p></div>
        <div class="bg-parchment/70 rounded-2xl p-3.5"><span class="text-xs font-bold text-forest">即興提示</span><p class="mt-1">${scale.tip}</p></div>
      </div>
      <p class="text-[11px] font-bold uppercase tracking-wider text-espresso/50 mb-2">鍵盤</p>
      <div class="mb-5">${keyboardSvg(notes, rPc)}</div>
      <p class="text-[11px] font-bold uppercase tracking-wider text-espresso/50 mb-2">吉他指板（標準調音，點音符可試聽）</p>
      <div class="overflow-x-auto pb-2" data-sf-fretboard>${fretboardSvg(notes, rPc)}</div>`;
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
