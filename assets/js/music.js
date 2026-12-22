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
 * 從 ABC 曲譜本體抽出「每小節的和弦」、段落（P: 標記）與反覆記號。
 * 回傳 {
 *   bars: [{ chords: ['Am6'], section: 'A', repeatStart, repeatEnd, ending: 1 | 2 | null }],
 *   sections: [{ label, start, length }],
 *   order: [0, 1, 2, …]   // 實際演奏順序（反覆、1／2 房展開後的小節索引）
 * }
 * bars 是「譜上寫的小節」，一格對一格；弱起小節（開頭沒有和弦、只是帶入的音）不算在內。
 * 只抽和弦，不解析音符時值：同一小節有多個和弦時平均分配拍數。
 */
export function extractChart(abc) {
  const lines = abc.split(/\r?\n/);
  const bodyStart = lines.findIndex(l => /^K:/.test(l));
  const body = lines.slice(bodyStart + 1);

  let bars = [];
  let section = null;
  let current = [];
  let barHasContent = false;
  let lastChord = null;
  let nextRepeatStart = false; // |: 之後的下一個小節是反覆起點
  let ending = null;           // 目前所在的房（1 或 2）

  const closeBar = () => {
    if (!barHasContent && current.length === 0) return false;
    const chords = current.length ? current : lastChord ? [lastChord] : [];
    bars.push({ chords, section, repeatStart: nextRepeatStart, repeatEnd: false, ending });
    nextRepeatStart = false;
    if (current.length) lastChord = current[current.length - 1];
    current = [];
    barHasContent = false;
    return true;
  };
  const setSection = label => { closeBar(); section = label; ending = null; };

  for (const rawLine of body) {
    const line = rawLine.replace(/%.*$/, '');
    if (/^\s*$/.test(line)) continue;
    const field = /^([A-Za-z]):\s*(.*)$/.exec(line);
    if (field) {
      if (field[1] === 'P') setSection(field[2].trim());
      continue;
    }
    const tokens = line.match(/"[^"]*"|\[[A-Za-z]:[^\]]*\]|\|\]|\|\||\[\||:\|\d|:\|\]?|\|:|::|\|\d?|\[\d|[^"|:[]+|\[/g) || [];
    for (const tok of tokens) {
      // 行內欄位，例如 [P:B]：依出現位置換段落，其他欄位略過
      const inline = /^\[([A-Za-z]):([^\]]*)\]$/.exec(tok);
      if (inline) { if (inline[1] === 'P') setSection(inline[2].trim()); continue; }
      if (tok.startsWith('"')) {
        const text = tok.slice(1, -1);
        if (/^[\^_<>@]/.test(text)) continue; // 文字註記，不是和弦
        if (parseChord(text)) current.push(text);
        continue;
      }
      const endNum = /^(?:\[|\||:\|)(\d)$/.exec(tok);    // [1、|1、:|2：下一個小節開始第幾房
      if (tok === '::' || tok.startsWith(':|')) {         // 反覆終點（這一小節唱完要回去）
        closeBar();
        if (bars.length) bars[bars.length - 1].repeatEnd = true;
        ending = null;
        if (tok === '::') nextRepeatStart = true;
      } else if (tok === '|:') {
        closeBar();
        ending = null;
        nextRepeatStart = true;
      } else if (tok === '||' || tok === '|]' || tok === '[|') {
        closeBar();
        ending = null;
      } else if (tok === '|' || /^\|\d$/.test(tok)) {
        closeBar();
      }
      if (endNum) { closeBar(); ending = Number(endNum[1]); continue; }
      if (!/^[|:[]/.test(tok) && /[A-Ga-gz]/.test(tok)) barHasContent = true;
    }
    // 第 2 房（以後的房）寫到行尾為止；第 1 房要等到反覆記號
    if (ending && ending !== 1) { closeBar(); ending = null; }
  }
  closeBar();

  // 弱起小節：第一小節沒有和弦、也不屬於任何段落，下一小節才進段落
  if (bars.length > 1 && !bars[0].chords.length && !bars[0].section && bars[1].section) {
    bars = bars.slice(1);
  }

  // 整理段落區塊
  const sections = [];
  bars.forEach((bar, i) => {
    const label = bar.section || '';
    const last = sections[sections.length - 1];
    if (last && last.label === label) last.length++;
    else sections.push({ label, start: i, length: 1 });
  });

  const chart = { bars, sections };
  chart.order = playOrder(chart, 0, bars.length - 1);
  return chart;
}

/**
 * 第 from ~ to 小節的實際演奏順序：遇到反覆終點回到反覆起點（沒有起點就回到範圍開頭），
 * 第二次經過時跳過第 1 房、改走第 2 房。範圍裡沒有第 2 房時不回頭（單純循環就好）。
 */
export function playOrder({ bars }, from, to) {
  const order = [];
  const done = new Set();
  let i = from;
  let start = from;
  let pass = 1;
  let afterEnding = false;
  while (i <= to && order.length < 4000) {
    const b = bars[i];
    if (b.repeatStart && pass === 1) start = i;
    if (b.ending === 1 && pass === 2) { i++; continue; }      // 第二次：跳過第 1 房
    if (!b.ending && afterEnding) { pass = 1; afterEnding = false; }
    order.push(i);
    if (b.ending) afterEnding = true;
    if (b.repeatEnd && !done.has(i)) {
      done.add(i);
      const hasSecond = bars.slice(i + 1, to + 1).some(x => x.ending && x.ending !== 1);
      if (!b.ending || hasSecond) { i = start; pass = 2; afterEnding = false; continue; }
    } else if (b.repeatEnd) pass = 1;
    i++;
  }
  if (!order.length) for (let k = from; k <= to; k++) order.push(k);
  return order;
}
