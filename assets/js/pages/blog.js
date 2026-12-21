// 網誌列表：分類篩選（網址 ?cat=guitar 可直接分享某分類）
import { initLayout, fetchJson } from '../ui.js';
import { localizePosts, postRow } from '../posts.js';
import { t, pick, esc } from '../i18n.js';

initLayout('blog');

const listEl = document.getElementById('post-list');
const filterEl = document.getElementById('category-filter');

{
  const data = await fetchJson('data/posts.json');
  const categories = data.categories;
  const posts = localizePosts(data.posts);
  let active = new URLSearchParams(location.search).get('cat') ?? 'all';

  const render = () => {
    const count = id => (id === 'all' ? posts.length : posts.filter(p => p.category === id).length);
    filterEl.innerHTML = [{ id: 'all', label: t('blog.all') }, ...categories.map(pick)]
      .filter(c => c.id === 'all' || c.id === active || count(c.id) > 0)
      .map(c => `<button data-cat="${c.id}" class="${c.id === active ? 'is-on' : ''}">${esc(c.label)}<sup>${count(c.id)}</sup></button>`)
      .join('');
    const shown = active === 'all' ? posts : posts.filter(p => p.category === active);
    listEl.innerHTML = shown.length
      ? shown.map(p => postRow(p, categories)).join('')
      : `<li><span></span><p class="muted">${t('blog.empty')}</p></li>`;
  };

  filterEl.addEventListener('click', e => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    active = b.dataset.cat;
    const url = new URL(location.href);
    active === 'all' ? url.searchParams.delete('cat') : url.searchParams.set('cat', active);
    history.replaceState(null, '', url);
    render();
  });
  render();
}
