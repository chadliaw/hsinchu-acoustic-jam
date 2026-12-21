// 網誌列表：分類篩選（網址 ?cat=guitar 可直接分享某分類）
import { initLayout, fetchJson } from '../ui.js';
import { postCard } from '../posts.js';

initLayout('blog');

const listEl = document.getElementById('post-list');
const filterEl = document.getElementById('category-filter');

{
  const { categories, posts } = await fetchJson('data/posts.json');
  posts.sort((a, b) => b.date.localeCompare(a.date));
  let active = new URLSearchParams(location.search).get('cat') ?? 'all';

  const render = () => {
    const counts = Object.fromEntries(categories.map(c => [c.id, posts.filter(p => p.category === c.id).length]));
    filterEl.innerHTML = [{ id: 'all', label: '全部' }, ...categories].map(c => {
      const on = c.id === active;
      const n = c.id === 'all' ? posts.length : counts[c.id];
      return `<button data-cat="${c.id}" class="px-3.5 py-1.5 rounded-full text-sm font-semibold border transition ${
        on ? 'bg-wood text-cream border-wood' : 'bg-cream text-espresso/70 border-espresso/15 hover:bg-parchment'
      }">${c.label} <span class="opacity-60 text-xs">${n}</span></button>`;
    }).join('');
    const shown = active === 'all' ? posts : posts.filter(p => p.category === active);
    listEl.innerHTML = shown.length
      ? shown.map(p => postCard(p, categories)).join('')
      : '<p class="text-sm text-espresso/60 col-span-full py-10 text-center">這個分類還沒有文章，歡迎投稿！</p>';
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
