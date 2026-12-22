// 練習頁的編輯器：新增練習、編輯現有練習，直接存回 GitHub 的 practice/<id>.abc（見 github.js）。
// 分類、風格、難度、說明放在表單，存檔時寫進 ABC 檔頭的註解行（見 practice-data.js）。
import { TYPES, LEVELS, makeExercise, readMeta, stripMeta, writeMeta } from './practice-data.js';
import { extractChart } from './music.js';
import { hasToken, saveTextFile, commitLink, sameText, slugify, VALID_NAME, mountTokenBox, revealTokenBox } from './github.js';
import { showToast } from './ui.js';
import { t, esc } from './i18n.js';

const $ = id => document.getElementById(id);
const PREVIEW_ID = '__preview';

let page = null;
/** { ex, original }：original 是 GitHub 上（打開時）的完整檔案內容；新增時 original 為 null */
let editing = null;
let timer = null;

const abcField = (abc, f) => (new RegExp(`^${f}:\\s*(.+)$`, 'm').exec(abc) || [])[1]?.trim() || '';

/** 表單 + ABC → 要存的完整檔案 */
function currentText() {
  const level = parseInt($('ex-level').value, 10);
  return writeMeta($('ex-abc').value, {
    type: $('ex-type').value,
    style: $('ex-style').value.split(/[,，、]/).map(s => s.trim()).filter(Boolean).join(', '),
    level: level || '',
    note: $('ex-note-zh').value.trim(),
    'note-en': $('ex-note-en').value.trim(),
  }).replace(/\s*$/, '\n');
}

const isDirty = () => !!editing && (editing.original == null || !sameText(currentText(), editing.original));

function fillForm(text) {
  const meta = readMeta(text);
  $('ex-abc').value = stripMeta(text).replace(/\s*$/, '\n');
  $('ex-type').value = TYPES.includes(meta.type) ? meta.type : 'lick';
  $('ex-level').value = LEVELS.includes(parseInt(meta.level, 10)) ? meta.level : '0';
  $('ex-style').value = meta.style || '';
  $('ex-note-zh').value = meta.note || '';
  $('ex-note-en').value = meta['note-en'] || '';
  const styles = [...new Set(page.list.flatMap(ex => ex.styles))].sort();
  $('ex-style-list').innerHTML = styles.map(s => `<option value="${esc(s)}">`).join('');
}

function renderHead() {
  const isNew = editing.original == null;
  $('editor-head').innerHTML = `<span>${isNew ? `<b>${t('practice.newTitle')}</b>` : `${t('practice.editing')} <b>${esc(editing.ex.title)}</b>`}</span>`
    + `<button id="close-ex-editor" class="linkbtn">${t('editor.close')}</button>`;
  $('close-ex-editor').addEventListener('click', close);
  $('ex-name').readOnly = !isNew;
  $('ex-revert').classList.toggle('hidden', isNew);
}

function renderSaveButton() {
  $('ex-save').textContent = t(hasToken() ? 'editor.save' : 'editor.saveNeedsToken');
}

function setStatus(html, cls = '') {
  $('save-status').className = `small ${cls}`;
  $('save-status').innerHTML = html;
}

function checkName() {
  const note = $('ex-name-note');
  if (editing?.original != null) { note.textContent = t('practice.fixedName'); note.classList.remove('err'); return true; }
  const name = $('ex-name').value.trim();
  let msg; let bad = false;
  if (!VALID_NAME.test(name)) { msg = t('upload.nameBad'); bad = true; }
  else if (page.list.some(ex => !ex.preview && ex.id === name)) { msg = t('practice.nameExists', { name }); bad = true; }
  else msg = t('practice.nameOk', { name });
  note.textContent = msg;
  note.classList.toggle('err', bad);
  $('ex-save').disabled = bad;
  return !bad;
}

/** 依表單內容更新上方的練習（譜、資訊、列表分組） */
function refresh() {
  if (!editing) return;
  const text = currentText();
  const msg = $('ex-abc-msg');
  try {
    const warnings = typeof ABCJS !== 'undefined' ? (ABCJS.renderAbc('*', text)[0]?.warnings ?? []) : [];
    const ex = editing.ex;
    const oldBpm = ex.bpm;
    Object.assign(ex, makeExercise(text, ex.entry), { id: ex.id, file: ex.file });
    page.setList(page.list, ex);
    if (ex.bpm !== oldBpm) page.refresh({ tempo: true });
    msg.className = warnings.length ? 'small err' : 'small ok';
    msg.innerHTML = warnings.length
      ? t('practice.abcBad', { msg: esc(warnings[0].replace(/<[^>]+>/g, '')) })
      : esc(t('practice.abcOk', { bars: extractChart(text).bars.length, key: ex.originalKey }));
  } catch (err) {
    console.error(err);
    msg.className = 'small err';
    msg.textContent = t('practice.abcBad', { msg: err.message });
  }
}

function show() {
  $('ex-editor').classList.remove('hidden');
  renderHead();
  renderSaveButton();
  checkName();
  setStatus('');
  refresh();
  $('ex-editor').scrollIntoView({ behavior: 'smooth', block: 'start' });
  setTimeout(() => $('ex-abc').focus({ preventScroll: true }), 400);
}

/** 沒存的修改不要留在畫面上：還原成打開時的樣子，並拿掉預覽 */
function discard() {
  if (!editing) return;
  const { ex, original } = editing;
  editing = null;
  if (original == null) {
    const list = page.list.filter(x => x !== ex);
    page.setList(list, page.current === ex ? list[0] : page.current);
  } else if (!sameText(ex.abc, original)) {
    Object.assign(ex, makeExercise(original, ex.entry), { id: ex.id, file: ex.file });
    page.setList(page.list, page.current);
    page.refresh({ tempo: true });
  }
}

function close() {
  if (isDirty() && !confirm(t('editor.confirmDiscard'))) return;
  discard();
  $('ex-editor').classList.add('hidden');
  $('practice').scrollIntoView({ behavior: 'smooth' });
}

function openExisting(ex) {
  if (!ex?.abc || ex.preview) return;
  if (editing?.ex === ex) { $('ex-editor').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (isDirty() && !confirm(t('editor.confirmDiscard'))) return;
  discard();
  editing = { ex, original: ex.abc };
  fillForm(ex.abc);
  $('ex-name').value = ex.id;
  show();
}

async function openNew() {
  if (editing?.original == null && editing) { $('ex-editor').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (isDirty() && !confirm(t('editor.confirmDiscard'))) return;
  discard();
  const text = t('practice.template');
  const ex = { ...makeExercise(text, { id: PREVIEW_ID }), id: PREVIEW_ID, file: null, preview: true, entry: { id: PREVIEW_ID } };
  editing = { ex, original: null };
  fillForm(text);
  $('ex-type').value = 'lick';
  $('ex-name').value = slugify(abcField(text, 'T'));
  page.setList([ex, ...page.list], ex);
  page.refresh({ tempo: true });
  show();
}

async function onSave() {
  if (!hasToken()) { revealTokenBox(); setStatus(t('editor.needToken'), 'muted'); return; }
  if (!checkName()) return;
  const text = currentText();
  if (editing.original != null && sameText(text, editing.original)) { setStatus(t('editor.noChanges'), 'muted'); return; }
  const name = $('ex-name').value.trim();
  const isNew = editing.original == null;
  const btn = $('ex-save');
  btn.disabled = true;
  setStatus(t('editor.saving'), 'muted');
  try {
    const result = await saveTextFile({ path: `practice/${name}.abc`, text, isNew, original: editing.original });
    if (isNew) {
      // 預覽變成正式的練習，之後就是「編輯這個練習」
      const ex = editing.ex;
      const file = `practice/${name}.abc`;
      Object.assign(ex, makeExercise(text, { id: name, file }), { id: name, file, preview: false, entry: { id: name, file } });
      page.setList(page.list, ex);
    }
    editing.original = text;
    renderHead();
    checkName();
    setStatus(`✓ ${t('editor.saved')}${commitLink(result)}`, 'ok');
    showToast(t('editor.savedToast'));
  } catch (err) {
    console.error(err);
    setStatus(`✗ ${esc(err.message || t('editor.errNetwork'))}`, 'err');
  } finally {
    btn.disabled = false;
  }
}

export function initPracticeEditor(api) {
  page = api;
  $('ex-type').innerHTML = TYPES.map(type => `<option value="${type}">${esc(t(`practice.type.${type}`))}</option>`).join('');
  $('ex-level').innerHTML = [0, ...LEVELS].map(l => `<option value="${l}">${esc(t(`practice.level.${l}`))}</option>`).join('');
  mountTokenBox($('token-slot'), renderSaveButton);

  $('edit-ex').addEventListener('click', () => openExisting(page.current));
  $('new-ex').addEventListener('click', openNew);
  $('ex-editor').addEventListener('input', e => {
    if (e.target.id === 'ex-name') { checkName(); return; }
    if (e.target.closest('#token-slot')) return;
    clearTimeout(timer);
    timer = setTimeout(refresh, 400);
    setStatus('');
  });
  $('ex-editor').addEventListener('change', e => { if (e.target.matches('select')) { clearTimeout(timer); refresh(); } });
  $('ex-save').addEventListener('click', onSave);
  $('ex-revert').addEventListener('click', () => {
    if (!editing?.original) return;
    fillForm(editing.original);
    refresh();
    setStatus(t('editor.reverted'), 'muted');
  });
  const copy = async () => { try { await navigator.clipboard.writeText(currentText()); return true; } catch { return false; } };
  $('ex-copy').addEventListener('click', async () => showToast(t((await copy()) ? 'upload.copied' : 'upload.copyFailed')));
  $('ex-download').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([currentText()], { type: 'text/plain' }));
    a.download = `${$('ex-name').value.trim() || 'exercise'}.abc`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast(t('upload.downloaded'));
  });
  window.addEventListener('beforeunload', e => { if (isDirty()) { e.preventDefault(); e.returnValue = ''; } });
}
