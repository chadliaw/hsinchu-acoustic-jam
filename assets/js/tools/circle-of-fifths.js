// 五度圈互動介面：點大調（外圈）或小調（內圈）→ 顯示調號、順階和弦、常用進行，並可試聽。
import { CIRCLE, keySignatureText, diatonicChords } from '../theory.js';
import { voicing } from '../music.js';
import { playMidi, getAudioContext, pluck } from '../audio.js';

const CX = 200, CY = 200;
const R = { outer: 190, mid: 135, inner: 85 };
const COLORS = { tonic: '#8B5E3C', near: '#3F6051', far: '#F3EDE2', dim: '#C9B79C' };

const PROGRESSIONS = [
  { name: 'I – V – vi – IV（Pop / Folk）', major: [0, 4, 5, 3] },
  { name: 'ii – V – I（爵士基本句）', major: [1, 4, 0, 0] },
  { name: 'I – vi – ii – V（Rhythm Changes）', major: [0, 5, 1, 4] },
  { name: 'i – iv – V7 – i（小調 / Gypsy）', minor: ['i', 'iv', 'V7', 'i'] },
];

function polar(r, angleDeg) {
  const a = (angleDeg - 90) * Math.PI / 180;
  return [CX + r * Math.cos(a), CY + r * Math.sin(a)];
}

function arc(r1, r2, a0, a1) {
  const [x0, y0] = polar(r2, a0), [x1, y1] = polar(r2, a1);
  const [x2, y2] = polar(r1, a1), [x3, y3] = polar(r1, a0);
  return `M${x0},${y0} A${r2},${r2} 0 0 1 ${x1},${y1} L${x2},${y2} A${r1},${r1} 0 0 0 ${x3},${y3} Z`;
}

const pretty = s => s.replace(/#/g, '♯').replace(/b(?=\d|m|$|7|dim|ø|maj)/g, '♭').replace(/^([A-G])b/, '$1♭');

export function initCircleOfFifths(root) {
  let sel = { index: 0, minor: false };

  root.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      <div>
        <svg viewBox="0 0 400 400" class="w-full max-w-md mx-auto select-none" role="img" aria-label="五度圈"></svg>
        <div class="flex flex-wrap justify-center gap-x-4 gap-y-1 mt-3 text-[11px] text-espresso/65">
          <span class="flex items-center gap-1.5"><i class="w-3 h-3 rounded-sm" style="background:${COLORS.tonic}"></i>主調</span>
          <span class="flex items-center gap-1.5"><i class="w-3 h-3 rounded-sm" style="background:${COLORS.near}"></i>順階和弦（IV、V、ii、iii、vi）</span>
          <span class="flex items-center gap-1.5"><i class="w-3 h-3 rounded-sm" style="background:${COLORS.dim}"></i>vii° 的根音</span>
        </div>
      </div>
      <div data-cof-info></div>
    </div>`;
  const svg = root.querySelector('svg');
  const info = root.querySelector('[data-cof-info]');

  function roleOf(i, ring) {
    const d = ((i - sel.index) % 12 + 12) % 12; // 順時針距離
    if (ring === 'major') {
      if (d === 0) return sel.minor ? 'near' : 'tonic';
      if (d === 1 || d === 11) return 'near';      // V、IV
    } else {
      if (d === 0) return sel.minor ? 'tonic' : 'near'; // vi（關係小調）
      if (d === 1 || d === 11) return 'near';            // iii、ii
      if (d === 2) return 'dim';                         // vii°（與該格小調同根音）
    }
    return 'far';
  }

  function drawSvg() {
    let out = '';
    CIRCLE.forEach((k, i) => {
      const a0 = i * 30 - 15, a1 = a0 + 30;
      for (const ring of ['major', 'minor']) {
        const [r1, r2] = ring === 'major' ? [R.mid, R.outer] : [R.inner, R.mid];
        const role = roleOf(i, ring);
        const fill = COLORS[role];
        const text = role === 'far' || role === 'dim' ? '#2C221E' : '#FAF7F2';
        const label = ring === 'major' ? (k.alt ? `${k.major}/${k.alt}` : k.major) : (k.altMinor ? `${k.minor}/${k.altMinor}` : k.minor);
        const [tx, ty] = polar((r1 + r2) / 2, i * 30);
        out += `<g data-i="${i}" data-ring="${ring}" class="cursor-pointer" tabindex="0" role="button" aria-label="${label}">
          <path d="${arc(r1, r2, a0, a1)}" fill="${fill}" stroke="#FAF7F2" stroke-width="2" class="transition-[fill] duration-200 hover:opacity-85"/>
          <text x="${tx}" y="${ty}" text-anchor="middle" dominant-baseline="central" fill="${text}"
            font-size="${ring === 'major' ? (label.length > 3 ? 13 : 18) : (label.length > 4 ? 10 : 13)}" font-weight="700" pointer-events="none">${pretty(label)}</text>
        </g>`;
      }
    });
    const k = CIRCLE[sel.index];
    const name = sel.minor ? k.minor : k.major;
    out += `<circle cx="${CX}" cy="${CY}" r="${R.inner - 4}" fill="#FAF7F2" stroke="#2C221E22"/>
      <text x="${CX}" y="${CY - 10}" text-anchor="middle" font-family="Playfair Display, serif" font-size="30" font-weight="700" fill="#2C221E">${pretty(name)}</text>
      <text x="${CX}" y="${CY + 20}" text-anchor="middle" font-size="12" fill="#2C221E99">${sel.minor ? 'minor' : 'major'}</text>`;
    svg.innerHTML = out;
  }

  function chordsForSelection() {
    const k = CIRCLE[sel.index];
    const maj = diatonicChords(k.major);
    if (!sel.minor) return maj.map(c => ({ ...c, play: c.symbol }));
    // 小調：從關係大調的 vi 開始，再補上和聲小調的 V7
    const order = [5, 6, 0, 1, 2, 3, 4];
    const romans = ['i', 'iiø', 'III', 'iv', 'v', 'VI', 'VII'];
    const list = order.map((idx, n) => ({ ...maj[idx], roman: romans[n], play: maj[idx].symbol }));
    const fifth = list[4].root;
    list.splice(5, 0, { roman: 'V7', root: fifth, symbol: fifth + '7', play: fifth + '7', harmonic: true });
    return list;
  }

  function drawInfo() {
    const k = CIRCLE[sel.index];
    const chords = chordsForSelection();
    const name = sel.minor ? k.minor.replace('m', '') + ' minor' : k.major + ' major';
    const relative = sel.minor ? `${k.major} major` : `${k.minor.replace('m', '')} minor`;
    const progs = PROGRESSIONS.filter(p => (sel.minor ? p.minor : p.major));

    info.innerHTML = `
      <h3 class="font-serif text-2xl font-bold">${pretty(name)}</h3>
      <p class="text-sm text-espresso/70 mt-1">${keySignatureText(k.sig)} ・ 關係調：${pretty(relative)}</p>

      <p class="text-[11px] font-bold uppercase tracking-wider text-espresso/50 mt-5 mb-2">順階和弦（點擊試聽）</p>
      <div class="grid grid-cols-4 sm:grid-cols-7 gap-2">
        ${chords.map(c => `
          <button data-chord="${c.play}" class="rounded-xl border px-1 py-2 text-center hover:border-wood hover:bg-wood/10 transition ${c.harmonic ? 'border-dashed border-wood/50 bg-wood/5' : 'border-espresso/15 bg-cream'}">
            <div class="text-[11px] font-bold text-wood">${c.roman}</div>
            <div class="${c.symbol.length > 5 ? 'text-xs' : 'text-sm'} font-bold whitespace-nowrap">${pretty(c.symbol)}</div>
          </button>`).join('')}
      </div>
      ${sel.minor ? '<p class="text-xs text-espresso/55 mt-2">虛線框 V7 來自和聲小調（升高第 7 音），是小調裡最常用的屬和弦。</p>' : ''}

      <p class="text-[11px] font-bold uppercase tracking-wider text-espresso/50 mt-5 mb-2">常用進行</p>
      <div class="flex flex-col gap-2">
        ${progs.map((p, i) => {
          const seq = sel.minor
            ? p.minor.map(r => chords.find(c => c.roman.replace('ø', '') === r.replace('ø', '')) ?? chords[0])
            : p.major.map(n => chords[n]);
          return `<button data-prog="${i}" data-seq="${seq.map(c => c.play).join(',')}" class="flex items-center justify-between gap-3 rounded-xl bg-parchment hover:bg-wood/15 px-3 py-2 text-left transition">
            <span class="text-xs text-espresso/65">${p.name}</span>
            <span class="text-sm font-bold">${seq.map(c => pretty(c.symbol)).join(' → ')}</span>
          </button>`;
        }).join('')}
      </div>

      <p class="text-xs text-espresso/55 mt-5 leading-relaxed">
        讀圖小訣竅：順時針走一格＝升五度（多一個 ♯）；相鄰的三個大調就是 <strong>IV – I – V</strong>，內圈正下方是它們的關係小調。
        移調時，整個進行在圈上「旋轉」即可。
      </p>`;
  }

  function render() { drawSvg(); drawInfo(); }

  svg.addEventListener('click', e => {
    const g = e.target.closest('[data-i]');
    if (!g) return;
    sel = { index: parseInt(g.dataset.i, 10), minor: g.dataset.ring === 'minor' };
    render();
    const k = CIRCLE[sel.index];
    const v = voicing(sel.minor ? k.minor : k.major);
    playMidi([v.bass, ...v.notes]);
  });
  svg.addEventListener('keydown', e => { if (e.key === 'Enter') e.target.closest('[data-i]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });

  info.addEventListener('click', async e => {
    const chordBtn = e.target.closest('[data-chord]');
    if (chordBtn) {
      const v = voicing(chordBtn.dataset.chord);
      playMidi([v.bass, ...v.notes]);
      return;
    }
    const progBtn = e.target.closest('[data-seq]');
    if (progBtn) {
      const ac = await getAudioContext();
      const t0 = ac.currentTime + 0.05;
      progBtn.dataset.seq.split(',').forEach((sym, i) => {
        const v = voicing(sym);
        const t = t0 + i * 1.1;
        pluck(ac, t, v.bass, 1, 1.2);
        v.notes.forEach((n, j) => pluck(ac, t + j * 0.025, n, 0.8, 1.1));
      });
    }
  });

  render();
}
