// 樂理資料：音階（以「級數記號」定義，可正確拼出字母與升降記號）與五度圈。
import { mod12 } from './music.js';
import { lang, t } from './i18n.js';

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const MAJOR_DEGREE = [0, 2, 4, 5, 7, 9, 11]; // 1~7 級在大調裡的半音數

/** 可選的主音（下拉選單用），採常見拼法 */
export const ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

/**
 * 音階定義：degrees 用級數記號（b3、#4…），同時決定音高與字母拼法。
 * group 用於下拉分組；chords 是常見搭配和弦；tip 是即興提示。
 */
export const SCALES = [
  { id: 'major', name: 'Major（Ionian）大調', group: '大調調式', degrees: ['1', '2', '3', '4', '5', '6', '7'], chords: 'Maj7、6', tip: '一切的基準。旋律常在 3、5、7 級落腳。' },
  { id: 'dorian', name: 'Dorian 多利安', group: '大調調式', degrees: ['1', '2', 'b3', '4', '5', '6', 'b7'], chords: 'm7、m6', tip: '小調但帶明亮的大 6 度，Funk、Modal Jazz 常用（So What）。' },
  { id: 'phrygian', name: 'Phrygian 弗里吉安', group: '大調調式', degrees: ['1', 'b2', 'b3', '4', '5', 'b6', 'b7'], chords: 'm7、sus4(b9)', tip: '小 2 度帶來西班牙／佛朗明哥色彩。' },
  { id: 'lydian', name: 'Lydian 利地安', group: '大調調式', degrees: ['1', '2', '3', '#4', '5', '6', '7'], chords: 'Maj7#11', tip: '#4 讓大七和弦飄浮起來，電影配樂感。' },
  { id: 'mixolydian', name: 'Mixolydian 米索利地安', group: '大調調式', degrees: ['1', '2', '3', '4', '5', '6', 'b7'], chords: '7、9、13', tip: '屬七和弦的基本音階，Blues / Rock / Folk 都適用。' },
  { id: 'aeolian', name: 'Natural Minor（Aeolian）自然小調', group: '大調調式', degrees: ['1', '2', 'b3', '4', '5', 'b6', 'b7'], chords: 'm7', tip: 'Pop 與 Rock 最常見的小調色彩。' },
  { id: 'locrian', name: 'Locrian 洛克利安', group: '大調調式', degrees: ['1', 'b2', 'b3', '4', 'b5', 'b6', 'b7'], chords: 'm7b5', tip: '小調 ii–V–i 中 iiø 的音階。' },

  { id: 'harmonic-minor', name: 'Harmonic Minor 和聲小調', group: '小調家族', degrees: ['1', '2', 'b3', '4', '5', 'b6', '7'], chords: 'm(maj7)、小調中的 V7', tip: 'Gypsy Jazz 必備！Minor Swing 在 Am 段落可直接使用（含 G#）。' },
  { id: 'melodic-minor', name: 'Melodic Minor 旋律小調（爵士）', group: '小調家族', degrees: ['1', '2', 'b3', '4', '5', '6', '7'], chords: 'm6、m(maj7)', tip: '爵士用法上下行相同；m6 和弦的最佳選擇。' },
  { id: 'phrygian-dominant', name: 'Phrygian Dominant 弗里吉安屬音階', group: '小調家族', degrees: ['1', 'b2', '3', '4', '5', 'b6', 'b7'], chords: '7b9（小調的 V7）', tip: '和聲小調第 5 音起算，E7 → Am 時用 E Phrygian Dominant 很有吉普賽味。' },
  { id: 'hungarian-minor', name: 'Hungarian Minor 匈牙利小調', group: '小調家族', degrees: ['1', '2', 'b3', '#4', '5', 'b6', '7'], chords: 'm(maj7)', tip: '兩個增二度，東歐與吉普賽旋律的招牌色彩。' },

  { id: 'lydian-dominant', name: 'Lydian Dominant 利地安屬音階', group: '旋律小調調式', degrees: ['1', '2', '3', '#4', '5', '6', 'b7'], chords: '7#11、9#11', tip: '旋律小調第 4 音起算，適合不解決的屬七或降二代理和弦（如 Bb7 → A）。' },
  { id: 'altered', name: 'Altered（Super Locrian）變化音階', group: '旋律小調調式', degrees: ['1', 'b2', '#2', '3', '#4', 'b6', 'b7'], chords: '7alt（7b9#9#11b13）', tip: '旋律小調第 7 音起算。屬七要解決時最緊張的選擇：b9、#9、#11、b13 全包。' },
  { id: 'locrian-n2', name: 'Locrian ♮2 半減音階', group: '旋律小調調式', degrees: ['1', '2', 'b3', '4', 'b5', 'b6', 'b7'], chords: 'm7b5', tip: '比 Locrian 多一個自然 9 度，iiø 更好聽。' },

  { id: 'major-pentatonic', name: 'Major Pentatonic 大調五聲', group: '五聲與藍調', degrees: ['1', '2', '3', '5', '6'], chords: '大三、6、Maj7', tip: '沒有半音，幾乎不會錯。Folk / Country 首選。' },
  { id: 'minor-pentatonic', name: 'Minor Pentatonic 小調五聲', group: '五聲與藍調', degrees: ['1', 'b3', '4', '5', 'b7'], chords: 'm7、7（藍調）', tip: '吉他手的第一個即興音階。' },
  { id: 'blues', name: 'Blues Scale 藍調音階', group: '五聲與藍調', degrees: ['1', 'b3', '4', 'b5', '5', 'b7'], chords: '7（整首 12 小節藍調）', tip: 'b5 是「藍調音」，經過就好，不要停太久。' },
  { id: 'major-blues', name: 'Major Blues 大調藍調', group: '五聲與藍調', degrees: ['1', '2', 'b3', '3', '5', '6'], chords: '7、6', tip: 'b3 → 3 的滑音是 Country Blues 的甜味。' },

  { id: 'bebop-dominant', name: 'Bebop Dominant 咆勃屬音階', group: '爵士對稱與其他', degrees: ['1', '2', '3', '4', '5', '6', 'b7', '7'], chords: '7', tip: '多一個經過音 7，讓八分音符下行時和弦音落在正拍。' },
  { id: 'half-whole', name: 'Half-Whole Diminished 半全減音階', group: '爵士對稱與其他', degrees: ['1', 'b2', '#2', '3', '#4', '5', '6', 'b7'], chords: '13b9、7b9', tip: '對稱音階，每小三度重複一次指型。' },
  { id: 'whole-half', name: 'Whole-Half Diminished 全半減音階', group: '爵士對稱與其他', degrees: ['1', '2', 'b3', '4', 'b5', '#5', '6', '7'], chords: 'dim7', tip: '用在減七和弦上。' },
  { id: 'whole-tone', name: 'Whole Tone 全音音階', group: '爵士對稱與其他', degrees: ['1', '2', '3', '#4', '#5', 'b7'], chords: '7#5、aug', tip: '只有兩種，夢幻、懸浮感（德布西）。' },
];

/** 英文版的音階名稱、分組、適用和弦與提示 */
const G = { maj: 'Major modes', min: 'Minor family', mel: 'Melodic minor modes', pen: 'Pentatonic & blues', sym: 'Bebop & symmetrical' };
const SCALES_EN = {
  major: { name: 'Major (Ionian)', group: G.maj, chords: 'maj7, 6', tip: 'The reference for everything else. Melodies tend to land on the 3rd, 5th and 7th.' },
  dorian: { name: 'Dorian', group: G.maj, chords: 'm7, m6', tip: 'Minor with a bright major 6th. Common in funk and modal jazz (So What).' },
  phrygian: { name: 'Phrygian', group: G.maj, chords: 'm7, sus4(b9)', tip: 'The flat 2nd gives it a Spanish, flamenco colour.' },
  lydian: { name: 'Lydian', group: G.maj, chords: 'maj7#11', tip: 'The #4 makes a major 7th chord float. Very film-score.' },
  mixolydian: { name: 'Mixolydian', group: G.maj, chords: '7, 9, 13', tip: 'The basic scale for dominant 7th chords. Works in blues, rock and folk.' },
  aeolian: { name: 'Natural minor (Aeolian)', group: G.maj, chords: 'm7', tip: 'The most common minor sound in pop and rock.' },
  locrian: { name: 'Locrian', group: G.maj, chords: 'm7b5', tip: 'The scale for the iiø in a minor ii–V–i.' },
  'harmonic-minor': { name: 'Harmonic minor', group: G.min, chords: 'm(maj7), V7 in minor', tip: 'Essential for gypsy jazz. Use it over the Am sections of Minor Swing (with the G#).' },
  'melodic-minor': { name: 'Melodic minor (jazz)', group: G.min, chords: 'm6, m(maj7)', tip: 'Same notes up and down in jazz. The best choice over an m6 chord.' },
  'phrygian-dominant': { name: 'Phrygian dominant', group: G.min, chords: '7b9 (V7 in minor)', tip: 'The 5th mode of harmonic minor. E phrygian dominant over E7 → Am sounds very gypsy.' },
  'hungarian-minor': { name: 'Hungarian minor', group: G.min, chords: 'm(maj7)', tip: 'Two augmented 2nds: the signature sound of Eastern European and gypsy melodies.' },
  'lydian-dominant': { name: 'Lydian dominant', group: G.mel, chords: '7#11, 9#11', tip: 'The 4th mode of melodic minor. Good on dominants that don\'t resolve, or tritone subs (Bb7 → A).' },
  altered: { name: 'Altered (super Locrian)', group: G.mel, chords: '7alt (7b9#9#11b13)', tip: 'The 7th mode of melodic minor. The most tense choice on a resolving dominant: b9, #9, #11 and b13 all at once.' },
  'locrian-n2': { name: 'Locrian ♮2', group: G.mel, chords: 'm7b5', tip: 'Locrian with a natural 9th. Makes the iiø sound sweeter.' },
  'major-pentatonic': { name: 'Major pentatonic', group: G.pen, chords: 'major triad, 6, maj7', tip: 'No half steps, so it\'s hard to hit a wrong note. The go-to for folk and country.' },
  'minor-pentatonic': { name: 'Minor pentatonic', group: G.pen, chords: 'm7, 7 (blues)', tip: 'Most guitarists\' first improvising scale.' },
  blues: { name: 'Blues scale', group: G.pen, chords: '7 (a whole 12-bar blues)', tip: 'The b5 is the "blue note". Pass through it; don\'t sit on it.' },
  'major-blues': { name: 'Major blues', group: G.pen, chords: '7, 6', tip: 'Sliding from b3 to 3 is the sweet sound of country blues.' },
  'bebop-dominant': { name: 'Bebop dominant', group: G.sym, chords: '7', tip: 'An extra passing note (natural 7) puts chord tones on the beat when you run eighth notes down.' },
  'half-whole': { name: 'Half-whole diminished', group: G.sym, chords: '13b9, 7b9', tip: 'Symmetrical: the fingering repeats every minor 3rd.' },
  'whole-half': { name: 'Whole-half diminished', group: G.sym, chords: 'dim7', tip: 'Use it over diminished 7th chords.' },
  'whole-tone': { name: 'Whole tone', group: G.sym, chords: '7#5, aug', tip: 'There are only two of them. Dreamy and floating (Debussy).' },
};

/** 依目前語言回傳音階的名稱、分組、和弦與提示 */
export const scaleText = s => (lang === 'en' ? { ...s, ...SCALES_EN[s.id] } : s);

/** 把級數記號轉成 { semis, letterOffset } */
function parseDegree(deg) {
  const m = /^(bb|b|##|#)?(\d+)$/.exec(deg);
  const acc = { bb: -2, b: -1, '': 0, '#': 1, '##': 2 }[m[1] || ''];
  const n = parseInt(m[2], 10);
  const idx = (n - 1) % 7;
  return { semis: MAJOR_DEGREE[idx] + acc + 12 * Math.floor((n - 1) / 7), letterOffset: idx };
}

const ACC_TEXT = { '-2': '𝄫', '-1': '♭', 0: '', 1: '♯', 2: '𝄪' };

/** 依主音拼出音階音名，例如 spellScale('A', altered) → A B♭ B♯ C♯ D♯ F G（正確字母拼法） */
export function spellScale(rootName, scale) {
  const rootLetter = LETTERS.indexOf(rootName[0]);
  const rootAcc = rootName.includes('#') ? 1 : rootName.includes('b') ? -1 : 0;
  const rootPc = mod12(LETTER_PC[rootLetter] + rootAcc);
  return scale.degrees.map(deg => {
    const { semis, letterOffset } = parseDegree(deg);
    const letterIdx = (rootLetter + letterOffset) % 7;
    const pc = mod12(rootPc + semis);
    let acc = pc - LETTER_PC[letterIdx];
    if (acc > 6) acc -= 12;
    if (acc < -6) acc += 12;
    return { degree: deg, pc, name: LETTERS[letterIdx] + (ACC_TEXT[acc] ?? '?'), semis };
  });
}

export function rootPc(rootName) {
  const l = LETTERS.indexOf(rootName[0]);
  return mod12(LETTER_PC[l] + (rootName.includes('#') ? 1 : rootName.includes('b') ? -1 : 0));
}

/** 級數記號 → 音程名稱 */
const INTERVAL_NAMES = {
  1: '根音', b2: '小二度 (b9)', 2: '大二度 (9)', '#2': '增二度 (#9)', b3: '小三度', 3: '大三度',
  4: '完全四度 (11)', '#4': '增四度 (#11)', b5: '減五度', 5: '完全五度', '#5': '增五度', b6: '小六度 (b13)',
  6: '大六度 (13)', b7: '小七度', 7: '大七度',
};
const INTERVAL_NAMES_EN = {
  1: 'Root', b2: 'Minor 2nd (b9)', 2: 'Major 2nd (9)', '#2': 'Augmented 2nd (#9)', b3: 'Minor 3rd', 3: 'Major 3rd',
  4: 'Perfect 4th (11)', '#4': 'Augmented 4th (#11)', b5: 'Diminished 5th', 5: 'Perfect 5th', '#5': 'Augmented 5th', b6: 'Minor 6th (b13)',
  6: 'Major 6th (13)', b7: 'Minor 7th', 7: 'Major 7th',
};
export const intervalName = deg => (lang === 'en' ? INTERVAL_NAMES_EN : INTERVAL_NAMES)[deg] ?? deg;

// ===== 五度圈 =====
// 依五度順序排列：大調、關係小調、調號
export const CIRCLE = [
  { major: 'C', minor: 'Am', sig: 0 },
  { major: 'G', minor: 'Em', sig: 1 },
  { major: 'D', minor: 'Bm', sig: 2 },
  { major: 'A', minor: 'F#m', sig: 3 },
  { major: 'E', minor: 'C#m', sig: 4 },
  { major: 'B', minor: 'G#m', sig: 5, alt: 'Cb' },
  { major: 'F#', minor: 'D#m', sig: 6, alt: 'Gb', altMinor: 'Ebm' },
  { major: 'Db', minor: 'Bbm', sig: -5, alt: 'C#' },
  { major: 'Ab', minor: 'Fm', sig: -4 },
  { major: 'Eb', minor: 'Cm', sig: -3 },
  { major: 'Bb', minor: 'Gm', sig: -2 },
  { major: 'F', minor: 'Dm', sig: -1 },
];

const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];

export function keySignatureText(sig) {
  if (sig === 0) return t('cof.noSig');
  return sig > 0
    ? t('cof.sharps', { n: sig, list: SHARP_ORDER.slice(0, sig).map(n => n + '♯').join(' ') })
    : t('cof.flats', { n: -sig, list: FLAT_ORDER.slice(0, -sig).map(n => n + '♭').join(' ') });
}

/** 大調順階和弦（七和弦），回傳 [{ roman, symbol, quality }] */
export function diatonicChords(majorName) {
  const notes = spellScale(majorName, SCALES[0]).map(n => n.name.replace('♯', '#').replace('♭', 'b'));
  const q = [['I', 'maj7'], ['ii', 'm7'], ['iii', 'm7'], ['IV', 'maj7'], ['V', '7'], ['vi', 'm7'], ['viiø', 'm7b5']];
  return notes.map((n, i) => ({ roman: q[i][0], root: n, symbol: n + q[i][1], triad: n + (['', 'm', 'm', '', '', 'm', 'dim'][i]) }));
}
