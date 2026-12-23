// 練習頁：Lick、音階模進、琶音……列表（依分類分組、可依風格和難度篩選）＋ 譜 ＋ 練習播放器。
import { loadExercises, loadAbc, TYPES, LEVELS, sortExercises } from '../practice-data.js';
import { createPlayer, keyPlan, wrapShift, lowestShift, withTempo } from '../practice-player.js';
import { initPracticeEditor } from '../practice-editor.js';
import { ABC_FORMAT, abcLayout, boxParts } from '../score.js';
import { INSTRUMENTS } from '../state.js';
import { parseKey, keyName, mod12, extractChart } from '../music.js';
import { initLayout, showToast, scrollToHash } from '../ui.js';
import { t, esc } from '../i18n.js';

const $ = id => document.getElementById(id);
initLayout('practice');

const prettyKey = k => (k || '').replace(/^([A-G])b/, '$1♭').replace(/^([A-G])#/, '$1♯');

const view = {
  list: [],
  current: null,       // 目前顯示的練習
  keyShift: 0,         // 音樂會調的升降（實際發聲）
  instrument: 'c',
  style: '',           // 篩選：風格（空字串 = 全部）
  level: 0,            // 篩選：難度（0 = 全部）
  bpm: 100,
  shown: 0,            // 譜面目前畫的是哪個移調（播放 12 個調時會變）
  timings: [],
  section: -1,         // 只練其中一段（ABC 的 P:）；-1 = 整份
};
const player = createPlayer();

// ===== 網址：?ex=am6-arpeggio&inst=bb&shift=2&part=1 =====
function readUrl() {
  const p = new URLSearchParams(location.search);
  const shift = parseInt(p.get('shift'), 10);
  return {
    id: p.get('ex'),
    instrument: INSTRUMENTS[p.get('inst')] ? p.get('inst') : 'c',
    keyShift: Number.isFinite(shift) ? Math.max(-6, Math.min(6, shift)) : 0,
    section: (parseInt(p.get('part'), 10) || 0) - 1,
  };
}
function syncUrl() {
  const url = new URL(location.href);
  const set = (k, v, def) => (v === def || v == null ? url.searchParams.delete(k) : url.searchParams.set(k, v));
  set('ex', view.current?.preview ? null : view.current?.id, null);
  set('inst', view.instrument, 'c');
  set('shift', view.keyShift, 0);
  set('part', view.section + 1, 0);
  history.replaceState(null, '', url);
}

// ===== 調性 =====
const keyFor = shift => { const k = parseKey(view.current.abc); return keyName(mod12(k.tonic + shift), k.minor); };
// C 譜和實際發聲同一個八度；移調樂器的譜收在 -6 ~ +5，以免跑太高
const writtenShift = shift => (view.instrument === 'c' ? shift : wrapShift(shift + INSTRUMENTS[view.instrument].offset));
const shortKey = name => prettyKey(name.replace(' major', '').replace(' minor', 'm'));

// ===== 列表與篩選 =====
const visible = ex => ex.preview
  || ((!view.style || ex.styles.includes(view.style)) && (!view.level || ex.level === view.level));

function renderFilters() {
  const styles = [...new Set(view.list.flatMap(ex => ex.styles))].sort((a, b) => a.localeCompare(b));
  const levels = LEVELS.filter(l => view.list.some(ex => ex.level === l));
  const chip = (attr, value, label, on) => `<button class="chip ${on ? 'is-on' : ''}" ${attr}="${esc(value)}">${esc(label)}</button>`;
  $('ex-filters').innerHTML =
    `<div class="chips">${chip('data-style', '', t('practice.all'), !view.style)}${styles.map(s => chip('data-style', s, s, view.style === s)).join('')}</div>` +
    (levels.length > 1 ? `<div class="chips">${chip('data-level', 0, t('practice.all'), !view.level)}${levels.map(l => chip('data-level', l, t(`practice.level.${l}`), view.level === l)).join('')}</div>` : '');
}

function renderList() {
  const item = ex => `<li><button data-ex="${esc(ex.id)}" class="${ex === view.current ? 'is-on' : ''}">
    <span class="t">${ex.preview ? `<span class="tag">${t('practice.previewTag')}</span>` : ''}${esc(ex.title)}</span>
    <span class="m">${[prettyKey(ex.key), ex.level ? t(`practice.level.${ex.level}`) : '', ex.styles.join(', ')].filter(Boolean).map(esc).join(' · ')}</span>
  </button></li>`;
  const shown = view.list.filter(visible);
  const groups = [
    { label: '', items: shown.filter(ex => ex.preview) },
    ...TYPES.map(type => ({ label: t(`practice.type.${type}`), items: shown.filter(ex => !ex.preview && ex.type === type) })),
  ];
  $('ex-list').innerHTML = groups.map(g => (g.items.length
    ? `${g.label ? `<p class="label">${esc(g.label)}</p>` : ''}<ol>${g.items.map(item).join('')}</ol>` : '')).join('')
    || `<p class="muted small">${t('practice.empty')}</p>`;
  $('picker-current').textContent = view.current?.title || '';
}

// ===== 段落：ABC 裡用 P: 分段的練習，可以只顯示、只播放其中一段 =====
function splitSections(abc) {
  const lines = abc.split(/\r?\n/);
  const k = lines.findIndex(l => /^K:/.test(l));
  const head = lines.slice(0, k + 1);
  const sections = [];
  for (const line of lines.slice(k + 1)) {
    const m = /^P:\s*(.+)$/.exec(line);
    if (m) sections.push({ label: m[1].trim(), lines: [line] });
    else if (sections.length) sections.at(-1).lines.push(line);
    else if (line.trim()) return []; // 第一段之前就有音符：不分段
  }
  return sections.length > 1 ? sections.map(s => ({ label: s.label, abc: [...head, ...s.lines].join('\n') })) : [];
}
/** 目前要顯示和播放的 ABC：整份，或選到的那一段 */
const activeAbc = () => splitSections(view.current.abc)[view.section]?.abc ?? view.current.abc;

function renderSections() {
  const list = splitSections(view.current.abc);
  if (view.section >= list.length) view.section = -1;
  const btn = (i, label) => `<button data-section="${i}" class="btn sm ${i === view.section ? 'is-on' : ''}" aria-pressed="${i === view.section}">${esc(label)}</button>`;
  $('ex-sections').innerHTML = list.length
    ? `<span class="muted small">${t('practice.section')}</span>${btn(-1, t('practice.whole'))}${list.map((s, i) => btn(i, s.label)).join('')}` : '';
}

// ===== 譜面 =====
function renderInfo() {
  const ex = view.current;
  const bars = extractChart(ex.abc).bars.length;
  $('ex-title').textContent = ex.title;
  $('ex-meta').innerHTML = [
    t(`practice.type.${ex.type}`), ex.styles.join(', '), ex.level ? t(`practice.level.${ex.level}`) : '',
    t('scores.originalKey', { key: ex.originalKey }), t('common.bars', { n: bars }), `♩=${ex.bpm}`,
  ].filter(Boolean).map(s => `<span>${esc(s)}</span>`).join('');
  $('ex-note').textContent = ex.note;
  $('ex-note').classList.toggle('hidden', !ex.note);
  const src = $('ex-source');
  src.classList.toggle('hidden', !ex.file);
  if (ex.file) { src.href = ex.file; src.textContent = `↓ ${t('scores.download', { ext: 'ABC' })}`; }
  $('edit-ex').classList.toggle('hidden', !!ex.preview);
  $('transpose-display').textContent = view.keyShift > 0 ? `+${view.keyShift}` : `${view.keyShift}`;
  document.querySelectorAll('.instrument-btn').forEach(b => b.classList.toggle('is-on', b.dataset.instrument === view.instrument));
  renderKeySummary(view.keyShift);
}

function renderKeySummary(shift) {
  const inst = INSTRUMENTS[view.instrument];
  const concert = keyFor(shift);
  $('key-summary').innerHTML = view.instrument === 'c'
    ? t('scores.currentKey', { key: concert })
    : t('scores.transposed', {
      concert, part: inst.label.replace('b', '♭'),
      written: keyFor(writtenShift(shift)), hint: t(inst.hint),
    });
}

const LETTERS = 'CDEFGAB';
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const ACC = { '': 0, '#': 1, b: -1 };
/** 和弦移調：根音的字母跟著主音一起移，拼法才會和譜上的音一致（G 小調的導音是 F♯，不是 G♭） */
function respell(name, from, to) {
  const steps = LETTERS.indexOf(to[0]) - LETTERS.indexOf(from[0]);
  const pc = r => LETTER_PC[LETTERS.indexOf(r[0])] + ACC[r[1] || ''];
  const move = root => {
    const letter = mod7(LETTERS.indexOf(root[0]) + steps);
    let acc = mod12(pc(root) + pc(to) - pc(from) - LETTER_PC[letter]);
    if (acc > 6) acc -= 12;
    return LETTERS[letter] + (acc > 0 ? '♯'.repeat(acc) : '♭'.repeat(-acc));
  };
  return name.replace(/^[A-G][#b]?/, move).replace(/\/([A-G][#b]?)$/, (m, bass) => `/${move(bass)}`)
    .replace(/\(#(\d+)\)/, '♯$1').replace(/b(?=\d)/g, '♭').replace(/#(?=\d)/g, '♯');
}
const mod7 = n => ((n % 7) + 7) % 7;

/**
 * 和弦名稱改用「不佔寬度」的註解（"^Am7"）來畫：ABCjs 會替和弦名稱預留寬度，全算在它下面那個音旁邊，
 * 八分音符多的練習就會第一個音很寬、其他音擠成一團。聲音用原本的 ABC，不受影響。
 */
function floatChords(abc, visualTranspose) {
  const root = shift => {
    const key = ABCJS.renderAbc('*', abc, { visualTranspose: shift })[0].lines.find(l => l.staff)?.staff[0].key;
    return key?.root + ({ sharp: '#', flat: 'b', '#': '#', b: 'b' }[key?.acc] || '');
  };
  const [from, to] = [root(0), root(visualTranspose)];
  if (!/^[A-G]/.test(from) || !/^[A-G]/.test(to)) return abc; // 沒有調性（K:none 等）就照原樣畫
  const lines = abc.split(/\r?\n/);
  const k = lines.findIndex(l => /^K:/.test(l));
  return lines.map((line, n) => (n <= k || /^(%|[A-Za-z]:)/.test(line) ? line
    : line.replace(/"([A-G][^"]*)"/g, (m, name) => `"^${respell(name, from, to)}"`))).join('\n');
}

/** 同一行的和弦名稱有沒有互相擠到（ABCjs 放不下時會把其中一個往上疊一層） */
function chordsCollide() {
  const chords = [...document.querySelectorAll('#paper .abcjs-chord text, #paper text.abcjs-chord')]
    .map(el => ({ line: el.closest('[class*="abcjs-l"]')?.classList.value.match(/abcjs-l\d+/)?.[0], box: el.getBBox() }));
  return chords.some((c, i) => {
    const prev = chords[i - 1];
    return prev && prev.line === c.line && (Math.abs(prev.box.y - c.box.y) > 3 || prev.box.x + prev.box.width > c.box.x - 3);
  });
}

/** 畫出 shift 這個移調的譜，回傳播放游標用的時間表 */
function renderScore(shift = view.keyShift) {
  if (typeof ABCJS === 'undefined') { $('paper').innerHTML = `<p class="muted">${t('scores.noEngine')}</p>`; return []; }
  view.shown = shift;
  const abc = floatChords(withTempo(activeAbc(), view.bpm), writtenShift(shift));
  const opts = {
    responsive: 'resize', add_classes: true, format: { ...ABC_FORMAT, annotationfont: 'Kalam 14' },
    visualTranspose: writtenShift(shift),
    paddingtop: 10, paddingbottom: 10, paddingleft: 4, paddingright: 4,
  };
  // 從一般寬度開始畫，和弦名稱互相擠到就加寬再畫；記住這份譜需要的寬度，換調時不用重試
  const start = abcLayout($('paper')).staffwidth ?? 680;
  const fitKey = `${view.current.id}/${view.section}/${start}`;
  if (view.fit?.key !== fitKey) view.fit = { key: fitKey, width: start };
  let visualObj;
  for (;;) {
    visualObj = ABCJS.renderAbc('paper', abc, { ...opts, staffwidth: view.fit.width })[0];
    document.querySelectorAll('#paper .abcjs-annotation').forEach(el => el.classList.add('abcjs-chord'));
    if (view.fit.width >= 1000 || !chordsCollide()) break;
    view.fit.width += 80;
  }
  boxParts($('paper'));
  view.timings = visualObj ? new ABCJS.TimingCallbacks(visualObj, {}).noteTimings : [];
  return view.timings;
}

function render() {
  if (!view.current) return;
  renderList();
  renderInfo();
  renderSections();
  renderScore();
  syncUrl();
}

// ===== 播放 =====
function setBpm(v) {
  view.bpm = Math.max(40, Math.min(260, parseInt(v, 10) || 100));
  $('bpm').value = view.bpm;
  $('bpm-value').textContent = view.bpm;
}

function setPlayingUi(on) {
  $('play-text').textContent = t(on ? 'practice.stop' : 'practice.play');
  $('play-icon').textContent = on ? '■' : '▶';
  $('play-btn').classList.toggle('is-live', on);
}

function clearCursor() {
  document.querySelectorAll('#paper .abcjs-playing').forEach(el => el.classList.remove('abcjs-playing'));
}

function stop() {
  player.stop();
  setPlayingUi(false);
  $('run-status').innerHTML = '';
  clearCursor();
  if (view.current && view.shown !== view.keyShift) { renderScore(); renderKeySummary(view.keyShift); }
}

/** 譜比畫面長時，播到畫面外（或被下方控制列蓋住）就捲過去 */
function followCursor(ev) {
  const el = ev?.elements?.[0]?.[0];
  if (!el) return;
  const r = el.getBoundingClientRect();
  const top = document.querySelector('.site-head').getBoundingClientRect().bottom;
  const bottom = document.querySelector('.practice-controls').getBoundingClientRect().top;
  if (r.top < top + 10 || r.bottom + 10 > bottom) window.scrollBy({ top: r.top - top - 70, behavior: 'smooth' });
}

async function play() {
  if (typeof ABCJS === 'undefined' || !ABCJS.synth?.supportsAudio()) { showToast(t('scores.noAudio')); return; }
  const mode = $('key-mode').value;
  const plan = keyPlan(view.keyShift, mode, parseInt($('key-repeats').value, 10), lowestShift(activeAbc()));
  const keys = plan.filter((s, i) => i === 0 || plan[i - 1] !== s);
  setPlayingUi(true);
  $('run-status').textContent = t('practice.preparing');
  try {
    await player.start({
      abc: activeAbc(),
      bpm: view.bpm,
      plan,
      click: $('click-on').checked,
      countIn: $('countin-on').checked,
      onPass: (index, shift) => {
        const timings = shift === view.shown ? view.timings : renderScore(shift);
        renderKeySummary(shift);
        if (mode === 'one') {
          $('run-status').innerHTML = t('practice.nowLoop', { key: esc(keyFor(shift)) });
        } else {
          const n = keys.indexOf(shift);
          $('run-status').innerHTML = t('practice.nowKey', {
            key: esc(shortKey(keyFor(shift))), n: n + 1, total: keys.length,
            next: esc(shortKey(keyFor(keys[(n + 1) % keys.length]))),
          });
        }
        return timings;
      },
      onCursor: ev => {
        clearCursor();
        ev?.elements?.forEach(set => set.forEach(el => el.classList.add('abcjs-playing')));
        followCursor(ev);
      },
    });
    if ($('countin-on').checked && player.playing && $('run-status').textContent === t('practice.preparing')) {
      $('run-status').textContent = t('practice.countingIn');
    }
  } catch (err) {
    console.warn('練習播放失敗：', err);
    showToast(t('scores.audioFailed'));
    stop();
  }
}

/** 播放中改了速度、調性設定等：用新設定重新開始 */
let restartTimer = null;
function restartIfPlaying() {
  if (!player.playing) return;
  clearTimeout(restartTimer);
  restartTimer = setTimeout(() => { player.stop(); play(); }, 300);
}

// ===== 切換練習 =====
let wanted = null;
async function select(ex, { keepTempo = false } = {}) {
  wanted = ex;
  if (!ex.abc) {
    const btn = $('ex-list').querySelector(`[data-ex="${CSS.escape(ex.id)}"]`);
    btn?.classList.add('is-loading');
    try { await loadAbc(ex); } catch (err) {
      console.error(err);
      showToast(t('scores.songFailed', { title: ex.title }));
      return false;
    } finally { btn?.classList.remove('is-loading'); }
  }
  if (wanted !== ex) return false;
  if (player.playing) stop();
  if (view.current && view.current !== ex) view.section = -1;
  view.current = ex;
  if (!keepTempo) setBpm(ex.bpm);
  render();
  return true;
}

// 給編輯器用：更新目前練習／預覽
const pageApi = {
  get list() { return view.list; },
  get current() { return view.current; },
  setList(list, keep) {
    if (player.playing) stop();
    view.list = sortExercises(list);
    view.current = keep;
    renderFilters();
    render();
  },
  refresh({ tempo = false } = {}) {
    if (player.playing) stop();
    if (tempo) setBpm(view.current.bpm);
    render();
  },
  select,
};

// ===== 啟動 =====
const url = readUrl();
Object.assign(view, { instrument: url.instrument, keyShift: url.keyShift, section: Math.max(-1, url.section) });

$('ex-list').addEventListener('click', e => {
  const btn = e.target.closest('[data-ex]');
  if (!btn) return;
  const ex = view.list.find(x => x.id === btn.dataset.ex);
  if (ex) { select(ex); setPickerOpen(false); }
});
const setPickerOpen = open => {
  $('song-picker').classList.toggle('open', open);
  $('picker-toggle').setAttribute('aria-expanded', open);
};
$('picker-toggle').addEventListener('click', () => setPickerOpen(!$('song-picker').classList.contains('open')));
$('ex-filters').addEventListener('click', e => {
  const b = e.target.closest('.chip');
  if (!b) return;
  if ('style' in b.dataset) view.style = b.dataset.style;
  if ('level' in b.dataset) view.level = parseInt(b.dataset.level, 10);
  renderFilters();
  renderList();
});
$('ex-sections').addEventListener('click', e => {
  const b = e.target.closest('[data-section]');
  if (!b) return;
  if (player.playing) stop();
  view.section = parseInt(b.dataset.section, 10);
  render();
});
document.querySelectorAll('.instrument-btn').forEach(btn => btn.addEventListener('click', () => {
  if (player.playing) stop();
  view.instrument = btn.dataset.instrument;
  render();
}));
const shiftBy = d => () => {
  if (player.playing) stop();
  view.keyShift = d === 0 ? 0 : Math.max(-6, Math.min(6, view.keyShift + d));
  render();
};
$('transpose-down').addEventListener('click', shiftBy(-1));
$('transpose-up').addEventListener('click', shiftBy(1));
$('transpose-reset').addEventListener('click', shiftBy(0));
$('bpm').addEventListener('input', e => { setBpm(e.target.value); restartIfPlaying(); });
$('bpm-down').addEventListener('click', () => { setBpm(view.bpm - 5); restartIfPlaying(); });
$('bpm-up').addEventListener('click', () => { setBpm(view.bpm + 5); restartIfPlaying(); });
['key-mode', 'key-repeats', 'click-on'].forEach(id => $(id).addEventListener('change', restartIfPlaying));
$('play-btn').addEventListener('click', () => (player.playing ? stop() : play()));
document.addEventListener('keydown', e => {
  // 空白鍵：開始／停止（不在輸入框裡時）
  if (e.code === 'Space' && !e.target.closest('input, textarea, select, button')) {
    e.preventDefault();
    player.playing ? stop() : play();
  }
});

// 旋轉手機或調整視窗跨過窄螢幕門檻時，重新排版譜面
let narrow = $('paper').clientWidth < 640;
window.addEventListener('resize', () => {
  const now = $('paper').clientWidth < 640;
  if (now !== narrow && !player.playing && view.current) { narrow = now; renderScore(); }
});

try {
  view.list = await loadExercises();
  if (!view.list.length) throw new Error(t('practice.empty'));
  renderFilters();
  const first = view.list.find(ex => ex.id === url.id) || view.list[0];
  if (!(await select(first)) && first !== view.list[0]) await select(view.list[0]);
  scrollToHash();
} catch (err) {
  console.error(err);
  $('paper').innerHTML = `<p>${esc(t('practice.loadFailed', { msg: err.message }))}<br><span class="muted small">${t('scores.localHint')}</span></p>`;
}
initPracticeEditor(pageApi);
