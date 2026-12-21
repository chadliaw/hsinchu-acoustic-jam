// 全站共用版面：導覽列、手機選單、頁尾、報名彈窗、Toast。
// 每一頁只要在 <body> 放 <div id="site-header"></div> 與 <div id="site-footer"></div>，
// 然後在頁面腳本呼叫 initLayout('scores') 即可。
const $ = id => document.getElementById(id);

export const NAV = [
  { key: 'home', href: 'index.html', label: '本期聚會' },
  { key: 'scores', href: 'scores.html', label: '樂譜' },
  { key: 'tools', href: 'tools.html', label: '小工具' },
  { key: 'blog', href: 'blog.html', label: '網誌' },
];

const LOGO_ICON = `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"/></svg>`;

function headerHtml(active) {
  const link = (n, mobile) => {
    const on = n.key === active;
    return mobile
      ? `<a href="${n.href}" class="block py-2 px-3 rounded-lg font-medium ${on ? 'bg-parchment text-wood' : 'hover:bg-parchment'}">${n.label}</a>`
      : `<a href="${n.href}" class="transition-colors ${on ? 'text-wood font-semibold' : 'text-espresso/75 hover:text-wood'}" ${on ? 'aria-current="page"' : ''}>${n.label}</a>`;
  };
  return `
  <header class="sticky top-0 z-40 bg-cream/90 backdrop-blur-md border-b border-espresso/10">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
      <div class="flex items-center justify-between h-16">
        <a href="index.html" class="flex items-center gap-2.5 group">
          <div class="w-9 h-9 rounded-full bg-forest text-cream flex items-center justify-center shadow-sm group-hover:bg-wood transition-colors">${LOGO_ICON}</div>
          <span class="font-serif font-bold text-lg sm:text-xl tracking-tight text-espresso">Hsinchu Acoustic Jam</span>
        </a>
        <nav class="hidden md:flex items-center gap-7 text-sm font-medium">
          ${NAV.map(n => link(n, false)).join('')}
          <button data-open-modal class="ml-2 px-4 py-2 rounded-full bg-wood hover:bg-wood-dark text-cream font-medium shadow-sm transition-all">前往報名</button>
        </nav>
        <button id="mobile-menu-btn" class="md:hidden p-2 rounded-lg text-espresso/80 hover:bg-parchment" aria-label="開啟選單">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16"/></svg>
        </button>
      </div>
    </div>
    <div id="mobile-menu" class="hidden md:hidden bg-cream border-t border-espresso/10 px-4 py-3 space-y-2 shadow-lg">
      ${NAV.map(n => link(n, true)).join('')}
      <button data-open-modal class="w-full mt-2 py-2.5 rounded-full bg-wood text-cream font-medium shadow-sm">前往報名</button>
    </div>
  </header>`;
}

const FOOTER_HTML = `
  <footer class="bg-espresso text-cream/80 py-10">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
      <div class="text-center sm:text-left">
        <p class="font-serif font-bold text-lg text-cream">Hsinchu Acoustic Jam</p>
        <p class="text-xs text-cream/60 mt-1">以譜會友，享受不插電的溫度與默契。</p>
      </div>
      <nav class="flex gap-5 text-xs">${NAV.map(n => `<a href="${n.href}" class="hover:text-cream">${n.label}</a>`).join('')}</nav>
      <div class="text-xs text-cream/50">© 2027 Hsinchu Acoustic Jam ・ Built with ABCjs & Web Audio API</div>
    </div>
  </footer>`;

const MODAL_HTML = `
  <div id="signup-modal" class="fixed inset-0 z-50 hidden items-center justify-center p-4 bg-espresso/60 backdrop-blur-sm">
    <div class="bg-cream rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-espresso/10 relative">
      <button data-close-modal class="absolute top-4 right-4 w-8 h-8 rounded-full hover:bg-parchment flex items-center justify-center text-espresso/70" aria-label="關閉">✕</button>
      <span class="inline-block px-3 py-1 rounded-full bg-forest/10 text-forest text-xs font-semibold mb-3"><span data-event="volume"></span> 報名須知</span>
      <h3 class="font-serif text-2xl font-bold text-espresso mb-2">加入我們的不插電聚會！</h3>
      <p class="text-sm text-espresso/75 leading-relaxed mb-5">
        為了確保每個人都能參與到且音量平衡，本次<span data-event="capacity"></span>。<span data-event="prepareNote"></span>
      </p>
      <div class="bg-parchment rounded-2xl p-4 text-xs text-espresso/80 space-y-1.5 mb-6 border border-espresso/10">
        <p><strong>📅 時間：</strong><span data-event="datetime"></span></p>
        <p><strong>📍 地點：</strong><span data-event="location"></span>（<span data-event="locationNote"></span>）</p>
        <p><strong>🎼 曲目：</strong><span data-event="setlistNames"></span></p>
        <p><strong>🎸 招募：</strong><span data-event="recruiting"></span></p>
      </div>
      <div class="flex flex-col gap-2.5">
        <a data-event-href="formUrl" href="#" target="_blank" rel="noopener noreferrer" class="w-full py-3 rounded-full bg-wood hover:bg-wood-dark text-cream text-center font-semibold shadow-sm transition-all">前往填寫報名表</a>
        <a href="scores.html" class="w-full py-2.5 rounded-full bg-transparent hover:bg-parchment text-espresso/75 text-center text-sm font-medium transition-all">先去看譜練習一下</a>
      </div>
    </div>
  </div>
  <div id="toast" class="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 hidden bg-espresso text-cream px-5 py-3 rounded-full text-sm shadow-xl"></div>`;

let toastTimeout = null;
export function showToast(msg) {
  const toast = $('toast');
  toast.textContent = msg;
  toast.classList.remove('hidden');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.add('hidden'), 3200);
}

export const openModal = () => $('signup-modal').classList.replace('hidden', 'flex');
export const closeModal = () => $('signup-modal').classList.replace('flex', 'hidden');

export async function fetchJson(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`無法載入 ${path}（HTTP ${res.status}）`);
  return res.json();
}

/** 把 event.json 的內容填進所有 data-event="欄位" 的元素 */
export function renderEvent(event, songs = []) {
  const titles = event.setlist.map(id => songs.find(s => s.id === id)?.title ?? id);
  const values = {
    ...event,
    badge: `${event.volume} ${event.status}｜${event.genres}`,
    datetime: `${event.date} ${event.time}`,
    setlistCount: `先看本期 ${titles.length} 首曲譜`,
    setlistNames: titles.join('、'),
    prepareNote: `報名前請先瀏覽本期 ${titles.length} 首曲目的 Lead Sheet（至少準備 ${event.minPrepared} 首即可）。`,
  };
  document.querySelectorAll('[data-event]').forEach(el => {
    const v = values[el.dataset.event];
    if (v !== undefined) el.textContent = v;
  });
  document.querySelectorAll('[data-event-href]').forEach(el => { el.href = values[el.dataset.eventHref]; });
}

/** 注入共用版面並綁定事件。回傳 event.json 內容（給首頁等需要的頁面使用） */
export async function initLayout(active) {
  $('site-header').outerHTML = headerHtml(active);
  $('site-footer').outerHTML = FOOTER_HTML + MODAL_HTML;

  document.addEventListener('click', e => {
    if (e.target.closest('[data-open-modal]')) { $('mobile-menu').classList.add('hidden'); openModal(); }
    if (e.target.closest('[data-close-modal]') || e.target.id === 'signup-modal') closeModal();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
  $('mobile-menu-btn').addEventListener('click', () => $('mobile-menu').classList.toggle('hidden'));

  try {
    const [event, index] = await Promise.all([fetchJson('data/event.json'), fetchJson('data/scores.json')]);
    renderEvent(event, index.scores);
    return event;
  } catch (err) {
    console.error(err);
    return null;
  }
}
