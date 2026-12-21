// 單篇文章：讀取 posts/<slug>.md → Markdown 轉 HTML → ```abc 區塊轉成五線譜
import { initLayout, fetchJson } from '../ui.js';

initLayout('blog');

const $ = id => document.getElementById(id);
const slug = new URLSearchParams(location.search).get('slug');

async function main() {
  const { categories, posts } = await fetchJson('data/posts.json');
  const post = posts.find(p => p.slug === slug);
  if (!post) throw new Error('找不到這篇文章');

  const res = await fetch(`posts/${encodeURIComponent(post.slug)}.md`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`文章檔案載入失敗（HTTP ${res.status}）`);
  // 去掉開頭的 front matter（--- ... ---），以及和標題重複的第一個「# 標題」
  let md = (await res.text()).replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
  md = md.replace(/^\s*#\s+(.+)\r?\n/, (line, h) => (h.trim() === post.title ? '' : line));

  const cat = categories.find(c => c.id === post.category);
  document.title = `${post.title}｜Hsinchu Acoustic Jam`;
  $('post-category').textContent = cat?.label ?? post.category;
  $('post-category').href = `blog.html?cat=${post.category}`;
  $('post-meta').textContent = `${post.date} ・ ${post.author ?? ''}`;
  $('post-title').textContent = post.title;

  const body = $('post-body');
  body.innerHTML = DOMPurify.sanitize(marked.parse(md));

  // ```abc 區塊 → ABCjs 五線譜（附試聽）
  body.querySelectorAll('pre > code.language-abc').forEach((code, i) => {
    const holder = document.createElement('div');
    holder.className = 'not-prose my-6 bg-white rounded-2xl border border-espresso/10 p-4';
    holder.innerHTML = `<div id="abc-${i}"></div><div id="abc-audio-${i}" class="mt-2"></div>`;
    code.parentElement.replaceWith(holder);
    const [visualObj] = ABCJS.renderAbc(`abc-${i}`, code.textContent, { responsive: 'resize', add_classes: true });
    if (ABCJS.synth.supportsAudio()) {
      const ctrl = new ABCJS.synth.SynthController();
      ctrl.load(`#abc-audio-${i}`, null, { displayPlay: true, displayProgress: true, displayRestart: true });
      ctrl.setTune(visualObj, false, { program: 24 });
    }
  });

  // 同分類的其他文章
  const related = posts.filter(p => p.category === post.category && p.slug !== post.slug).slice(0, 3);
  if (related.length) {
    $('related').classList.remove('hidden');
    $('related-list').innerHTML = related.map(p =>
      `<a href="post.html?slug=${encodeURIComponent(p.slug)}" class="block py-2 text-sm hover:text-wood">${p.title}</a>`).join('');
  }
}

main().catch(err => {
  console.error(err);
  $('post-title').textContent = '文章載入失敗';
  $('post-body').innerHTML = `<p>${err.message}。<a href="blog.html">回到網誌列表</a></p>`;
});
