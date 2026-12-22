// MusicXML / MXL → ABC Notation 轉換器（針對 Lead Sheet：單一旋律聲部 + 和弦記號）
// 支援：調號、拍號、速度、譜號、音高與臨時記號、附點、連音（三連音等）、延音線、和聲音、
// 和弦記號（harmony）、排練記號（→ P: 段落）、反覆記號與 1./2. 房、終止線、文字標示、弱起小節、
// 曲中換調／換拍號、八分音符連 beam（照原檔的 beam 設定）。只取第一個聲部（part）、第一行譜表的第一個聲部（voice）；歌詞、力度、倚音會略過。

const MAJOR_BY_FIFTHS = { '-7': 'Cb', '-6': 'Gb', '-5': 'Db', '-4': 'Ab', '-3': 'Eb', '-2': 'Bb', '-1': 'F', 0: 'C', 1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', 6: 'F#', 7: 'C#' };
const MINOR_BY_FIFTHS = { '-7': 'Abm', '-6': 'Ebm', '-5': 'Bbm', '-4': 'Fm', '-3': 'Cm', '-2': 'Gm', '-1': 'Dm', 0: 'Am', 1: 'Em', 2: 'Bm', 3: 'F#m', 4: 'C#m', 5: 'G#m', 6: 'D#m', 7: 'A#m' };
const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];

// MusicXML <kind> → 本站和弦解析器看得懂的寫法
const KIND = {
  major: '', minor: 'm', augmented: 'aug', diminished: 'dim', dominant: '7',
  'major-seventh': 'maj7', 'minor-seventh': 'm7', 'diminished-seventh': 'dim7',
  'augmented-seventh': '7#5', 'half-diminished': 'm7b5', 'major-minor': 'm(maj7)',
  'major-sixth': '6', 'minor-sixth': 'm6', 'dominant-ninth': '9', 'major-ninth': 'maj9',
  'minor-ninth': 'm9', 'dominant-11th': '11', 'major-11th': 'maj11', 'minor-11th': 'm11',
  'dominant-13th': '13', 'major-13th': 'maj13', 'minor-13th': 'm13',
  'suspended-second': 'sus2', 'suspended-fourth': 'sus4', power: '5',
};

const ACC = { '-2': '__', '-1': '_', 0: '=', 1: '^', 2: '^^' };
const ALTER_TEXT = { '-2': 'bb', '-1': 'b', 1: '#', 2: '##' };

const txt = (el, sel) => el?.querySelector(sel)?.textContent?.trim() ?? '';
const num = (el, sel, d = 0) => { const v = parseFloat(txt(el, sel)); return Number.isFinite(v) ? v : d; };
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/** 長度（以 L:1/8 為單位的分數）→ ABC 長度字串 */
function lengthStr(n, d) {
  const g = gcd(n, d); n /= g; d /= g;
  if (d === 1) return n === 1 ? '' : String(n);
  if (n === 1) return d === 2 ? '/' : `/${d}`;
  return `${n}/${d}`;
}

/** duration（divisions = 每個四分音符的單位數）→ 以八分音符為 1 的 ABC 長度 */
function durationToAbc(duration, divisions) {
  return lengthStr(Math.round(duration * 2 * 960), Math.round(divisions * 960));
}

function keyAccidentals(fifths) {
  const map = {};
  if (fifths > 0) SHARP_ORDER.slice(0, fifths).forEach(s => { map[s] = 1; });
  if (fifths < 0) [...SHARP_ORDER].reverse().slice(0, -fifths).forEach(s => { map[s] = -1; });
  return map;
}

const keyLabel = (fifths, mode) => (mode === 'minor' ? MINOR_BY_FIFTHS : MAJOR_BY_FIFTHS)[fifths] ?? 'C';

function pitchToAbc(step, octave) {
  if (octave >= 5) return step.toLowerCase() + "'".repeat(octave - 5);
  return step + ','.repeat(Math.max(0, 4 - octave));
}

function harmonyToSymbol(h) {
  const kindEl = h.querySelector('kind');
  const kind = kindEl?.textContent.trim() || 'major';
  if (kind === 'none') return 'N.C.';
  const root = txt(h, 'root > root-step');
  if (!root) return null;
  let quality = KIND[kind] ?? (kindEl?.getAttribute('text') || '');
  h.querySelectorAll('degree').forEach(dg => {
    const type = txt(dg, 'degree-type');
    if (type === 'subtract') return;
    const alter = ALTER_TEXT[num(dg, 'degree-alter')] ?? '';
    quality += (type === 'add' && !alter ? 'add' : alter) + txt(dg, 'degree-value');
  });
  const bassStep = txt(h, 'bass > bass-step');
  const bass = bassStep ? `/${bassStep}${ALTER_TEXT[num(h, 'bass > bass-alter')] ?? ''}` : '';
  return root + (ALTER_TEXT[num(h, 'root > root-alter')] ?? '') + quality + bass;
}

/** 解壓 .mxl（ZIP）取得 MusicXML 文字。需要頁面先載入 JSZip。 */
export async function readMxl(arrayBuffer) {
  if (typeof JSZip === 'undefined') throw new Error('缺少 JSZip，無法解壓 MXL');
  const zip = await JSZip.loadAsync(arrayBuffer);
  let path = null;
  const container = zip.file('META-INF/container.xml');
  if (container) {
    const doc = new DOMParser().parseFromString(await container.async('string'), 'application/xml');
    path = doc.querySelector('rootfile')?.getAttribute('full-path');
  }
  if (!path || !zip.file(path)) path = Object.keys(zip.files).find(n => !n.startsWith('META-INF') && /\.(musicxml|xml)$/i.test(n));
  if (!path) throw new Error('MXL 檔裡找不到 MusicXML 內容');
  return zip.file(path).async('string');
}

/** 依副檔名讀取樂譜（.mxl / .musicxml / .xml / .abc）→ ABC 文字 */
export async function scoreToAbc(name, { buffer, text }) {
  if (/\.mxl$/i.test(name)) return musicXmlToAbc(await readMxl(await buffer()));
  if (/\.(musicxml|xml)$/i.test(name)) return musicXmlToAbc(await text());
  return text();
}

export function musicXmlToAbc(xmlText, { measuresPerLine = 4 } = {}) {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('MusicXML 格式錯誤');
  if (!doc.querySelector('score-partwise')) throw new Error('只支援 score-partwise 格式（MuseScore、Finale、Sibelius 匯出的預設格式）');
  const part = doc.querySelector('part');
  if (!part) throw new Error('MusicXML 裡沒有任何聲部');

  // ===== 標頭 =====
  const title = txt(doc, 'work > work-title') || txt(doc, 'movement-title')
    || [...doc.querySelectorAll('credit-words')].map(c => c.textContent.trim()).find(Boolean) || 'Untitled';
  const composer = txt(doc, 'identification > creator[type="composer"]');
  const firstAttr = part.querySelector('measure attributes');
  let divisions = num(firstAttr, 'divisions', 1);
  let fifths = num(firstAttr, 'key > fifths', 0);
  const mode = txt(firstAttr, 'key > mode');
  const timeEl = firstAttr?.querySelector('time');
  const timeSymbol = timeEl?.getAttribute('symbol');
  const meter = timeSymbol === 'common' ? 'C' : timeSymbol === 'cut' ? 'C|'
    : `${txt(timeEl, 'beats') || 4}/${txt(timeEl, 'beat-type') || 4}`;
  const clefSign = txt(firstAttr, 'clef > sign');
  const clefOct = num(firstAttr, 'clef > clef-octave-change');
  let tempo = Math.round(parseFloat(part.querySelector('sound[tempo]')?.getAttribute('tempo'))) || Math.round(num(part, 'metronome > per-minute', 0)) || null;

  let clef = '';
  if (clefSign === 'F') clef = ' clef=bass';
  else if (clefSign === 'C') clef = ' clef=alto';
  else if (clefSign === 'G' && clefOct === -1) clef = ' clef=treble-8';

  const header = ['X:1', `T:${title}`];
  if (composer) header.push(`C:${composer}`);
  header.push(`M:${meter}`, 'L:1/8');
  if (tempo) header.push(`Q:1/4=${tempo}`);
  header.push(`K:${keyLabel(fifths, mode)}${clef}`);

  // ===== 本體 =====
  const out = [];        // 輸出行
  let line = [];         // 目前行的 token（字串）
  let measuresInLine = 0;
  let keyAcc = keyAccidentals(fifths);
  let targetVoice = null;

  const flush = () => { if (line.length) out.push(line.join(' ')); line = []; measuresInLine = 0; };
  const isBar = t => /^(\||:\||\|:|::|\|\]|\|\|)$/.test(t);

  // ===== Beam（八分音符的連桿）=====
  // ABC 裡音符之間沒有空格才會連 beam。優先照 MusicXML 的 <beam> 標記（begin / continue / end），
  // 檔案裡完全沒有 beam 標記時，改成「同一拍內、比一拍短的音符連在一起」。
  const hasBeamInfo = !!part.querySelector('note beam');
  let beats = parseInt(txt(timeEl, 'beats'), 10) || 4;
  let beatType = parseInt(txt(timeEl, 'beat-type'), 10) || 4;
  const beatLength = () => {
    if (beatType === 8 && beats % 3 === 0 && beats > 3) return divisions * 1.5; // 6/8、9/8、12/8：附點四分音符一組
    if (beatType === 4 && beats === 4) return divisions * 2;                    // 4/4：慣例是半小節（四個八分音符）一組
    return divisions * 4 / beatType;
  };
  const beamed = (a, b) => {
    if (hasBeamInfo) return (a.beam === 'begin' || a.beam === 'continue') && (b.beam === 'continue' || b.beam === 'end');
    if (a.rest || b.rest) return false;
    if (b.prefix || a.tuplet !== b.tuplet) return false; // 連音自己一組，不和前後的一般音符相連
    const beat = beatLength();
    const flagged = n => n.written < divisions; // 八分音符或更短（四分音符以上本來就不連）
    return flagged(a) && flagged(b) && Math.floor(a.pos / beat + 1e-6) === Math.floor(b.pos / beat + 1e-6);
  };

  const measures = [...part.children].filter(el => el.tagName === 'measure');
  measures.forEach((measure, mIdx) => {
    const barAcc = {};
    const events = [];        // 字串（行內欄位）或音符物件
    let chords = [];
    let texts = [];
    let leftRepeat = false;
    let ending = null;
    let rightBar = '|';
    let rehearsal = null;
    let tupletLeft = 0;
    let pos = 0; // 目前音符在小節內的位置（divisions），沒有 beam 標記時用來分拍
    const newSystem = mIdx > 0 && !!measure.querySelector('print[new-system="yes"], print[new-page="yes"]');

    for (const el of measure.children) {
      if (el.tagName === 'attributes') {
        const d = num(el, 'divisions', 0);
        if (d) divisions = d;
        if (mIdx > 0 && el.querySelector('key > fifths')) {
          fifths = num(el, 'key > fifths', 0);
          keyAcc = keyAccidentals(fifths);
          events.push(`[K:${keyLabel(fifths, txt(el, 'key > mode'))}]`);
        }
        if (el.querySelector('time > beats')) {
          beats = parseInt(txt(el, 'time > beats'), 10) || beats;
          beatType = parseInt(txt(el, 'time > beat-type'), 10) || beatType;
          if (mIdx > 0) events.push(`[M:${beats}/${beatType}]`);
        }
      } else if (el.tagName === 'direction') {
        rehearsal = txt(el, 'rehearsal') || rehearsal;
        el.querySelectorAll('words').forEach(w => { const t = w.textContent.trim(); if (t) texts.push(t.replace(/"/g, "'")); });
        if (el.querySelector('segno')) texts.push('Segno');
        if (el.querySelector('coda')) texts.push('Coda');
        const t = parseFloat(el.querySelector('sound[tempo]')?.getAttribute('tempo'));
        if (mIdx > 0 && t && Math.round(t) !== tempo) { tempo = Math.round(t); events.push(`[Q:1/4=${tempo}]`); }
      } else if (el.tagName === 'harmony') {
        const sym = harmonyToSymbol(el);
        if (sym) chords.push(sym);
      } else if (el.tagName === 'barline') {
        const repeat = el.querySelector('repeat')?.getAttribute('direction');
        const end = el.querySelector('ending');
        const style = txt(el, 'bar-style');
        if ((el.getAttribute('location') || 'right') === 'left') {
          if (repeat === 'forward') leftRepeat = true;
          if (end && end.getAttribute('type') === 'start') ending = end.getAttribute('number');
        } else if (repeat === 'backward') rightBar = ':|';
        else if (style === 'light-heavy') rightBar = '|]';
        else if (style === 'light-light') rightBar = '||';
      } else if (el.tagName === 'note') {
        if (el.querySelector('grace, cue')) continue;
        if ((txt(el, 'staff') || '1') !== '1') continue;
        const voice = txt(el, 'voice') || '1';
        if (targetVoice === null) targetVoice = voice;
        if (voice !== targetVoice) continue;

        const isChordTone = !!el.querySelector('chord');
        let pitch;
        if (el.querySelector('rest')) pitch = 'z';
        else {
          const step = txt(el, 'pitch > step');
          const octave = num(el, 'pitch > octave', 4);
          const alter = Math.round(num(el, 'pitch > alter', 0));
          const k = step + octave;
          const current = k in barAcc ? barAcc[k] : (keyAcc[step] ?? 0);
          barAcc[k] = alter;
          pitch = (alter !== current ? ACC[alter] : '') + pitchToAbc(step, octave);
        }
        const tie = [...el.querySelectorAll('tie')].some(t => t.getAttribute('type') === 'start');

        if (isChordTone) {
          const last = [...events].reverse().find(e => typeof e === 'object');
          if (last) { last.pitches.push(pitch); last.tie ||= tie; }
          continue;
        }

        let duration = num(el, 'duration', 0);
        const onset = pos;
        pos += duration; // 實際佔的時間（連音已經算在 duration 裡）
        let prefix = '';
        const tm = el.querySelector('time-modification');
        if (tm) {
          const actual = num(tm, 'actual-notes', 3);
          const normal = num(tm, 'normal-notes', 2);
          duration = duration * actual / normal; // 換算成記譜上的時值
          if (tupletLeft <= 0) {
            let count = 0;
            for (let s = el; s; s = s.nextElementSibling) {
              if (s.tagName !== 'note' || s.querySelector('chord, grace')) continue;
              if ((txt(s, 'voice') || '1') !== targetVoice) continue;
              if (!s.querySelector('time-modification')) break;
              count++;
              if (s.querySelector('tuplet[type="stop"]')) break;
            }
            count = Math.max(1, count);
            prefix = actual === 3 && normal === 2 && count === 3 ? '(3' : `(${actual}:${normal}:${count}`;
            tupletLeft = count;
          }
          tupletLeft--;
        }

        events.push({
          prefix,
          deco: chords.map(c => `"${c}"`).join('') + texts.map(t => `"^${t}"`).join(''),
          pitches: [pitch],
          len: durationToAbc(duration, divisions),
          tie,
          rest: pitch === 'z',
          tuplet: !!tm,
          beam: (el.querySelector('beam[number="1"]') || el.querySelector('beam'))?.textContent.trim() || null,
          pos: onset,
          written: duration, // 記譜上的時值（連音已換算回來）
        });
        chords = [];
        texts = [];
      }
    }
    // 小節末端沒有音符可掛的和弦 → 掛在不佔拍的 y 上
    if (chords.length) events.push(chords.map(c => `"${c}"`).join('') + 'y');

    // 換行／段落（弱起小節後的第一個段落記號用行內標記，避免弱起小節獨佔一行）
    const afterPickup = mIdx === 1 && measures[0].getAttribute('implicit') === 'yes' && !out.length;
    if (rehearsal && afterPickup) line.push(`[P:${rehearsal}]`);
    else if (rehearsal) { flush(); out.push(`P:${rehearsal}`); }
    else if (newSystem || measuresInLine >= measuresPerLine) flush();

    if (leftRepeat) {
      const prev = line[line.length - 1] ?? (out.length ? null : null);
      if (prev === '|') line[line.length - 1] = '|:';
      else if (prev === ':|') line[line.length - 1] = '::';
      else line.push('|:');
    }
    if (ending) {
      if (line.length && isBar(line[line.length - 1])) line[line.length - 1] += `[${ending}`;
      else line.push(`[${ending}`);
    }
    let prev = null; // 上一個音符：要連 beam 就直接接在同一個 token 後面（不留空格）
    for (const e of events) {
      if (typeof e === 'string') { line.push(e); prev = null; continue; }
      const body = e.pitches.length > 1 ? `[${e.pitches.join('')}]` : e.pitches[0];
      const token = `${e.prefix}${e.deco}${body}${e.len}${e.tie ? '-' : ''}`;
      if (prev && beamed(prev, e)) line[line.length - 1] += token;
      else line.push(token);
      prev = e;
    }
    if (mIdx === measures.length - 1 && rightBar === '|') rightBar = '|]';
    line.push(rightBar);
    // 弱起小節（開頭不完整的那一小節）不算進「一行幾小節」，第一行才會有完整的四小節
    if (!(mIdx === 0 && measure.getAttribute('implicit') === 'yes')) measuresInLine++;
  });
  flush();

  return `${header.join('\n')}\n${out.join('\n')}\n`;
}
