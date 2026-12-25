// 全站共用版面：頁首（含中英切換）、頁尾、報名彈窗、Toast。
// 每一頁在 <body> 放 <div id="site-header"></div> 與 <div id="site-footer"></div>，
// 再從頁面腳本呼叫 initLayout('scores') 即可。
import { lang, t, pick, applyI18n, setLang, formatDate } from './i18n.js';

const $ = id => document.getElementById(id);

export const NAV = [
  { key: 'home', href: 'index.html', label: 'nav.home' },
  { key: 'scores', href: 'scores.html', label: 'nav.scores' },
  { key: 'practice', href: 'practice.html', label: 'nav.practice' },
  { key: 'chords', href: 'chords.html', label: 'nav.chords' },
  { key: 'tools', href: 'tools.html', label: 'nav.tools' },
  { key: 'blog', href: 'blog.html', label: 'nav.blog' },
];

function headerHtml(active) {
  return `
  <header class="site-head">
    <div class="wrap">
      <a class="logo" href="index.html">Hsinchu Acoustic Jam</a>
      <nav class="site-nav">
        ${NAV.map(n => `<a href="${n.href}" ${n.key === active ? 'aria-current="page"' : ''}>${t(n.label)}</a>`).join('')}
        <button class="signup" data-open-modal>${t('nav.signup')}</button>
        <button class="lang" data-switch-lang lang="${lang === 'en' ? 'zh-Hant' : 'en'}">${t('nav.switch')}</button>
      </nav>
    </div>
  </header>`;
}

function footerHtml() {
  return `
  <footer class="site-foot">
    <div class="wrap">
      <span>${t('site.tagline')}</span>
      <nav>${NAV.map(n => `<a href="${n.href}">${t(n.label)}</a>`).join('')}</nav>
      <span>${t('footer.credit')}</span>
    </div>
  </footer>`;
}

const MODAL_HTML = `
  <div id="signup-modal" class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
    <div class="modal-card">
      <button class="x" data-close-modal data-i18n-aria="common.close">✕</button>
      <h3 id="modal-title" data-event="modalTitle"></h3>
      <p class="small" data-event="modalBody"></p>
      <dl class="facts">
        <dt data-i18n="event.when"></dt><dd data-event="datetime"></dd>
        <dt data-i18n="event.where"></dt><dd><span data-event="location"></span><br><span class="muted small" data-event="locationNote"></span></dd>
        <dt data-i18n="event.setlist"></dt><dd data-event="setlistNames"></dd>
        <dt data-i18n="event.wanted"></dt><dd data-event="recruiting"></dd>
      </dl>
      <a class="btn solid" data-event-href="formUrl" href="#" target="_blank" rel="noopener noreferrer" data-i18n="modal.form"></a>
      <a class="btn" href="scores.html" data-i18n="modal.charts"></a>
    </div>
  </div>
  <div id="toast" class="toast hidden" role="status"></div>`;

let toastTimeout = null;
export function showToast(msg) {
  const toast = $('toast');
  toast.textContent = msg;
  toast.classList.remove('hidden');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.add('hidden'), 3200);
}

export const openModal = () => $('signup-modal').classList.add('open');
export const closeModal = () => $('signup-modal').classList.remove('open');

export async function fetchJson(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(t('common.loadFailed', { path, status: res.status }));
  return res.json();
}

/** 把 event.json 整理成畫面要用的文字（含英文覆寫與日期格式） */
export function eventView(raw, scores = []) {
  const event = pick(raw);
  const titles = event.setlist.map(id => scores.find(s => s.id === id)?.title ?? id);
  return {
    ...event,
    titles,
    status: t(event.open === false ? 'event.closed' : 'event.open'),
    date: formatDate(event.date),
    time: `${event.start} – ${event.end}`,
    datetime: `${formatDate(event.date)}　${event.start} – ${event.end}`,
    capacity: t('event.capacity', { min: event.capacityMin, max: event.capacityMax }),
    setlistNames: titles.join(t('event.list')),
    modalTitle: t('modal.title', { volume: event.volume }),
    modalBody: t('modal.body', { max: event.capacityMax, n: titles.length, min: event.minPrepared }),
  };
}

/** 內容是載入後才填進去的，網址有 #錨點 時要等內容到位再捲過去 */
export function scrollToHash() {
  if (!location.hash) return;
  try { document.querySelector(decodeURIComponent(location.hash))?.scrollIntoView({ behavior: 'instant' }); } catch { /* 不是合法選擇器 */ }
}

/** 把聚會資訊填進所有 data-event="欄位" 的元素 */
export function renderEvent(view) {
  document.querySelectorAll('[data-event]').forEach(el => {
    const v = view[el.dataset.event];
    if (v !== undefined) el.textContent = v;
  });
  document.querySelectorAll('[data-event-href]').forEach(el => { el.href = view[el.dataset.eventHref]; });
}

/** 注入共用版面、套用語言並綁定事件。回傳整理好的聚會資訊（給首頁使用） */
export async function initLayout(active) {
  $('site-header').outerHTML = headerHtml(active);
  $('site-footer').outerHTML = footerHtml() + MODAL_HTML;
  applyI18n();
  const pageTitle = document.querySelector('meta[name="i18n-title"]')?.content;
  if (pageTitle) document.title = `${t(pageTitle)}｜Hsinchu Acoustic Jam`;

  document.addEventListener('click', e => {
    if (e.target.closest('[data-open-modal]')) openModal();
    if (e.target.closest('[data-close-modal]') || e.target.id === 'signup-modal') closeModal();
    if (e.target.closest('[data-switch-lang]')) setLang(lang === 'en' ? 'zh' : 'en');
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

  try {
    const [event, index] = await Promise.all([fetchJson('data/event.json'), fetchJson('data/scores.json')]);
    const view = eventView(event, index.scores);
    renderEvent(view);
    return { view, scores: index.scores };
  } catch (err) {
    console.error(err);
    return null;
  }
}
