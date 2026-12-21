// 五度圈互動介面：點大調（外圈）或小調（內圈）→ 顯示調號、順階和弦、常用進行，並可試聽。
import { CIRCLE, keySignatureText, diatonicChords } from '../theory.js';
import { voicing } from '../music.js';
import { playMidi, getAudioContext, pluck } from '../audio.js';
import { t } from '../i18n.js';

const CX = 200, CY = 200;
const R = { outer: 190, mid: 135, inner: 85 };
// 墨色深淺表示角色：主調最深、順階和弦次之、vii° 淺灰、其餘留白
const COLORS = { tonic: '#1d1b19', near: '#6b6458', far: '#f3efe6', dim: '#d6cebf' };
const TEXT = { tonic: '#f3efe6', near: '#f3efe6', far: '#1d1b19', dim: '#1d1b19' };

const PROGRESSIONS = [
  { name: 'cof.p1', major: [0, 4, 5, 3] },
  { name: 'cof.p2', major: [1, 4, 0, 0] },
  { name: 'cof.p3', major: [0, 5, 1, 4] },
  { name: 'cof.p4', minor: ['i', 'iv', 'V7', 'i'] },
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
    <div class="cof">
      <div>
        <svg viewBox="0 0 400 400" role="img" aria-label="${t('tools.circle')}"></svg>
        <div class="legend">
          <span><i style="background:${COLORS.tonic}"></i>${t('cof.legendTonic')}</span>
          <span><i style="background:${COLORS.near}"></i>${t('cof.legendNear')}</span>
          <span><i style="background:${COLORS.dim}"></i>${t('cof.legendDim')}</span>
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
        const label = ring === 'major' ? (k.alt ? `${k.major}/${k.alt}` : k.major) : (k.altMinor ? `${k.minor}/${k.altMinor}` : k.minor);
        const [tx, ty] = polar((r1 + r2) / 2, i * 30);
        out += `<g data-i="${i}" data-ring="${ring}" tabindex="0" role="button" aria-label="${label}">
          <path d="${arc(r1, r2, a0, a1)}" fill="${COLORS[role]}" stroke="#1d1b19" stroke-width="1"/>
          <text x="${tx}" y="${ty}" text-anchor="middle" dominant-baseline="central" fill="${TEXT[role]}" font-family="Kalam, serif"
            font-size="${ring === 'major' ? (label.length > 3 ? 14 : 20) : (label.length > 4 ? 11 : 15)}" font-weight="700" pointer-events="none">${pretty(label)}</text>
        </g>`;
      }
    });
    const k = CIRCLE[sel.index];
    const name = sel.minor ? k.minor : k.major;
    out += `<circle cx="${CX}" cy="${CY}" r="${R.inner}" fill="#f3efe6" stroke="#1d1b19" stroke-width="2"/>
      <circle cx="${CX}" cy="${CY}" r="${R.outer}" fill="none" stroke="#1d1b19" stroke-width="2"/>
      <text x="${CX}" y="${CY - 8}" text-anchor="middle" font-family="Kalam, serif" font-size="34" font-weight="700" fill="#1d1b19">${pretty(name)}</text>
      <text x="${CX}" y="${CY + 22}" text-anchor="middle" font-family="Kalam, serif" font-size="14" fill="#7d766a">${sel.minor ? 'minor' : 'major'}</text>`;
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
      <p class="key-name">${pretty(name)}</p>
      <p class="small muted" style="margin:0">${keySignatureText(k.sig)} · ${t('cof.relative', { key: pretty(relative) })}</p>

      <p class="label" style="margin-top:20px">${t('cof.chords')}</p>
      <div class="chord-row ${chords.length > 7 ? 'eight' : ''}">
        ${chords.map(c => `
          <button data-chord="${c.play}" class="${c.harmonic ? 'dashed' : ''}">
            <span class="r">${c.roman}</span><span class="c">${pretty(c.symbol)}</span>
          </button>`).join('')}
      </div>
      ${sel.minor ? `<p class="small muted" style="margin:6px 0 0">${t('cof.harmonic')}</p>` : ''}

      <p class="label" style="margin-top:20px">${t('cof.progressions')}</p>
      <ul class="prog-list">
        ${progs.map(p => {
          const seq = sel.minor
            ? p.minor.map(r => chords.find(c => c.roman.replace('ø', '') === r.replace('ø', '')) ?? chords[0])
            : p.major.map(n => chords[n]);
          return `<li><button data-seq="${seq.map(c => c.play).join(',')}">
            <span class="nm">${t(p.name)}</span><span class="seq">${seq.map(c => pretty(c.symbol)).join(' – ')}</span>
          </button></li>`;
        }).join('')}
      </ul>

      <p class="small muted" style="margin-top:18px">${t('cof.tip')}</p>`;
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
        const at = t0 + i * 1.1;
        pluck(ac, at, v.bass, 1, 1.2);
        v.notes.forEach((n, j) => pluck(ac, at + j * 0.025, n, 0.8, 1.1));
      });
    }
  });

  render();
}
