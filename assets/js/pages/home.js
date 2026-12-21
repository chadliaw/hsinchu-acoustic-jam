// 首頁：本期聚會（event.json）＋ 本期曲目 ＋ 最新文章
import { initLayout, fetchJson } from '../ui.js';
import { localizePosts, postRow } from '../posts.js';
import { esc } from '../i18n.js';

const layout = await initLayout('home');

// 本期曲目：曲名與調來自譜檔索引，速度以 songs.json 的補充資訊優先
if (layout) {
  const { songs = [] } = await fetchJson('data/songs.json').catch(() => ({}));
  document.getElementById('setlist').innerHTML = layout.view.setlist.map(id => {
    const s = layout.scores.find(x => x.id === id);
    if (!s) return '';
    const meta = songs.find(x => x.id === id) ?? {};
    const bpm = meta.bpm || s.bpm;
    const info = [s.key, bpm && `♩=${bpm}`].filter(Boolean).join(' · ');
    return `<li><a class="t" href="scores.html?song=${encodeURIComponent(id)}">${esc(s.title)}</a><span class="dots"></span><span class="meta">${info}</span></li>`;
  }).join('');
}

fetchJson('data/posts.json').then(({ categories, posts }) => {
  document.getElementById('latest-posts').innerHTML =
    localizePosts(posts).slice(0, 5).map(p => postRow(p, categories, { summary: false })).join('');
}).catch(err => console.error(err));
