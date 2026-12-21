// 首頁：本期聚會（event.json）＋ 三大入口 ＋ 最新文章
import { initLayout, fetchJson } from '../ui.js';
import { postCard } from '../posts.js';

initLayout('home');

fetchJson('data/posts.json').then(({ categories, posts }) => {
  const latest = [...posts].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  document.getElementById('latest-posts').innerHTML = latest.map(p => postCard(p, categories)).join('');
}).catch(err => console.error(err));
