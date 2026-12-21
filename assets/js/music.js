// 樂理工具：調性解析、和弦移調、從 ABC 抽出和弦進行與段落。
// 這個模組沒有任何 DOM 相依，方便未來寫測試或給其他小工具共用。

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

// 用降記號書寫的調（大調主音 / 小調主音 的 pitch class）
const FLAT_MAJOR_TONICS = new Set([5, 10, 3, 8, 1, 6]); // F Bb Eb Ab Db Gb
const FLAT_MINOR_TONICS = new Set([2, 7, 0, 5, 10, 3]); // Dm Gm Cm Fm Bbm Ebm

export const mod12 = n => ((n % 12) + 12) % 12;

export function noteToPc(name) {
  const m = /^([A-Ga-g])([#b]?)/.exec(name);
  if (!m) return null;
  let pc = LETTER_PC[m[1].toUpperCase()];
  if (m[2] === '#') pc += 1;
  if (m[2] === 'b') pc -= 1;
  return mod12(pc);
}

export function pcToName(pc, preferFlat) {
  return (preferFlat ? FLAT_NAMES : SHARP_NAMES)[mod12(pc)];
}

/** 解析 ABC 的 K: 欄位，例如 "Am"、"G"、"Bb"、"F#m"、"D dorian" */
export function parseKey(abc) {
  const line = /^K:\s*(.+)$/m.exec(abc);
  const raw = line ? line[1].trim() : 'C';
  const m = /^([A-G][#b]?)\s*(m(?:in(?:or)?)?|maj(?:or)?|dor(?:ian)?|mix(?:olydian)?)?/i.exec(raw);
  if (!m) return { tonic: 0, minor: false, label: raw };
  const tonic = noteToPc(m[1]);
  const mode = (m[2] || '').toLowerCase();
  const minor = mode.startsWith('m') && !mode.startsWith('maj') && !mode.startsWith('mix');
  return { tonic, minor, label: raw };
}

export function keyPrefersFlat(tonic, minor) {
  return minor ? FLAT_MINOR_TONICS.has(mod12(tonic)) : FLAT_MAJOR_TONICS.has(mod12(tonic));
}

export function keyName(tonic, minor) {
  const flat = keyPrefersFlat(tonic, minor);
  return `${pcToName(tonic, flat)} ${minor ? 'minor' : 'major'}`;
}

/** 解析和弦符號 → { root, quality, bass } （root/bass 為 pitch class） */
export function parseChord(symbol) {
  const m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(symbol.trim());
  if (!m) return null;
  return { root: noteToPc(m[1]), quality: m[2] || '', bass: m[3] ? noteToPc(m[3]) : null };
}

export function transposeChord(symbol, semitones, preferFlat) {
  if (mod12(semitones) === 0) return symbol; // 不移調時保留原譜拼法（例如 A 小調裡的 Bb7）
  const c = parseChord(symbol);
  if (!c) return symbol;
  const root = pcToName(c.root + semitones, preferFlat);
  const bass = c.bass === null ? '' : '/' + pcToName(c.bass + semitones, preferFlat);
  return root + c.quality + bass;
}

/** 依和弦性質回傳相對根音的半音組成 */
export function chordIntervals(quality) {
  const q = quality.replace(/\s/g, '');
  if (/^(m7b5|ø)/.test(q)) return [0, 3, 6, 10];
  if (/^(dim7|o7)/.test(q)) return [0, 3, 6, 9];
  if (/^(dim|o)/.test(q)) return [0, 3, 6];
  if (/^(aug|\+)/.test(q)) return [0, 4, 8];
  if (/^sus2/.test(q)) return [0, 2, 7];
  if (/^sus/.test(q)) return [0, 5, 7, q.includes('7') ? 10 : null].filter(x => x !== null);
  const minor = /^(m|min|-)(?!aj)/.test(q);
  const third = minor ? 3 : 4;
  if (/(maj7|M7|Δ)/.test(q)) return [0, third, 7, 11];
  if (/6/.test(q) && !/9|11|13/.test(q)) return [0, third, 7, 9];
  if (/(7|9|11|13)/.test(q)) return [0, third, 7, 10];
  return [0, third, 7];
}

/** 把和弦配成吉他常見音域（E3 ~ E4 附近）的封閉和聲，回傳 MIDI 音高 */
export function voicing(symbol, shift = 0) {
  const c = parseChord(symbol);
  if (!c) return null;
  const root = c.root + shift;
  const notes = chordIntervals(c.quality).map(iv => {
    let m = 48 + mod12(root + iv); // C3 起算
    if (m < 52) m += 12;           // 不低於 E3
    return m;
  }).sort((a, b) => a - b);
  let bass = 36 + mod12(c.bass === null ? root : c.bass + shift); // C2 ~ B2
  if (bass < 40) bass += 12;                                      // 不低於 E2
  return { notes, bass, fifth: bass + 7 > 52 ? bass - 5 : bass + 7 };
}

/** 每小節拍數（給節拍器與和弦循環用） */
export function parseMeter(abc) {
  const m = /^M:\s*(\S+)/m.exec(abc);
  if (!m || m[1] === 'C' || m[1] === 'C|') return { beats: 4, label: '4/4' };
  const [num, den] = m[1].split('/').map(Number);
  if (!num || !den) return { beats: 4, label: '4/4' };
  // 6/8、9/8、12/8 以附點四分音符為一拍
  const beats = den === 8 && num % 3 === 0 ? num / 3 : num;
  return { beats, label: m[1] };
}

/**
 * 從 ABC 曲譜本體抽出「每小節的和弦」與段落（P: 標記）。
 * 回傳 { bars: [{ chords: ['Am6'], section: 'A' }], sections: [{ label, start, length }] }
 * 只抽和弦，不解析音符時值：同一小節有多個和弦時平均分配拍數。
 */
export function extractChart(abc) {
  const lines = abc.split(/\r?\n/);
  const bodyStart = lines.findIndex(l => /^K:/.test(l));
  const body = lines.slice(bodyStart + 1);

  const bars = [];
  let section = null;
  let current = [];
  let barHasContent = false;
  let lastChord = null;

  const closeBar = () => {
    if (!barHasContent && current.length === 0) return;
    const chords = current.length ? current : lastChord ? [lastChord] : [];
    bars.push({ chords, section });
    if (current.length) lastChord = current[current.length - 1];
    current = [];
    barHasContent = false;
  };

  for (const rawLine of body) {
    const line = rawLine.replace(/%.*$/, '');
    if (/^\s*$/.test(line)) continue;
    const field = /^([A-Za-z]):\s*(.*)$/.exec(line);
    if (field) {
      if (field[1] === 'P') section = field[2].trim();
      continue;
    }
    // 移除行內欄位，例如 [P:B]，並記錄段落
    const cleaned = line.replace(/\[([A-Za-z]):([^\]]*)\]/g, (_, k, v) => {
      if (k === 'P') { closeBar(); section = v.trim(); }
      return ' ';
    });
    const tokens = cleaned.match(/"[^"]*"|\|\]|\|\||\[\||:\|\]?|\|:|::|\|\d?|[^"|:]+/g) || [];
    for (const tok of tokens) {
      if (tok.startsWith('"')) {
        const text = tok.slice(1, -1);
        if (/^[\^_<>@]/.test(text)) continue; // 文字註記，不是和弦
        if (parseChord(text)) current.push(text);
      } else if (/^(\|\]|\|\||\[\||:\|\]?|\|:|::|\|\d?)$/.test(tok)) {
        closeBar();
      } else if (/[A-Ga-gz]/.test(tok)) {
        barHasContent = true;
      }
    }
  }
  closeBar();

  // 整理段落區塊
  const sections = [];
  bars.forEach((bar, i) => {
    const label = bar.section || '';
    const last = sections[sections.length - 1];
    if (last && last.label === label) last.length++;
    else sections.push({ label, start: i, length: 1 });
  });

  return { bars, sections };
}
