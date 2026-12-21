// 單篇文章：讀取 posts/<slug>.md → Markdown 轉 HTML → ```abc 區塊轉成五線譜
import { initLayout, fetchJson } from '../ui.js';
import { localizePosts, postRow, postUrl, categoryLabel } from '../posts.js';
import { ABC_FORMAT, abcLayout, boxParts } from '../score.js';
import { lang, t, formatDate, esc } from '../i18n.js';

initLayout('blog');

const $ = id => document.getElementById(id);
const slug = new URLSearchParams(location.search).get('slug');

async function main() {
  const { categories, posts } = await fetchJson('data/posts.json');
  const post = posts.find(p => p.slug === slug);
  if (!post) throw new Error(t('blog.notFound'));

  const res = await fetch(`posts/${encodeURIComponent(post.slug)}.md`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(t('common.loadFailed', { path: `${post.slug}.md`, status: res.status }));
  // 去掉開頭的 front matter（--- ... ---），以及和標題重複的第一個「# 標題」
  let md = (await res.text()).replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
  md = md.replace(/^\s*#\s+(.+)\r?\n/, (line, h) => (h.trim() === post.title ? '' : line));

  const postLang = post.lang ?? 'zh';
  document.title = `${post.title}｜Hsinchu Acoustic Jam`;
  $('post-category').textContent = categoryLabel(categories, post.category);
  $('post-category').href = `blog.html?cat=${post.category}`;
  $('post-meta').textContent = [formatDate(post.date, { year: 'numeric', month: 'long', day: 'numeric' }), post.author].filter(Boolean).join(' · ');
  $('post-title').textContent = post.title;

  const body = $('post-body');
  body.lang = postLang === 'en' ? 'en' : 'zh-Hant';
  body.innerHTML = DOMPurify.sanitize(marked.parse(md));

  // 另一種語言的版本
  const base = post.base ?? post.slug;
  const other = posts.find(p => (p.base ?? p.slug) === base && p.slug !== post.slug);
  const note = $('other-lang');
  if (other) {
    // 連結文字用「另一個版本」的語言寫，看不懂目前語言的人也認得出來
    const toEn = (other.lang ?? 'zh') === 'en';
    note.innerHTML = `<a href="${postUrl(other.slug)}" lang="${toEn ? 'en' : 'zh-Hant'}">${toEn ? 'Read in English →' : '閱讀中文版 →'}</a>`;
    note.classList.remove('hidden');
  } else if (postLang !== lang) {
    note.textContent = t(postLang === 'zh' ? 'blog.onlyZh' : 'blog.onlyEn');
    note.classList.toggle('hidden', !note.textContent);
  }

  // ```abc 區塊 → ABCjs 五線譜（附試聽）
  body.querySelectorAll('pre > code.language-abc').forEach((code, i) => {
    const holder = document.createElement('div');
    holder.className = 'abc-block';
    holder.innerHTML = `<div id="abc-${i}"></div><div id="abc-audio-${i}"></div>`;
    code.parentElement.replaceWith(holder);
    const [visualObj] = ABCJS.renderAbc(`abc-${i}`, code.textContent, {
      responsive: 'resize', add_classes: true, format: ABC_FORMAT, ...abcLayout(holder),
    });
    boxParts(holder);
    if (ABCJS.synth.supportsAudio()) {
      const ctrl = new ABCJS.synth.SynthController();
      ctrl.load(`#abc-audio-${i}`, null, { displayPlay: true, displayProgress: true, displayRestart: true });
      ctrl.setTune(visualObj, false, { program: 24 });
    }
  });

  // 同分類的其他文章（每篇只列目前語言的版本）
  const related = localizePosts(posts).filter(p => p.category === post.category && p.base !== base).slice(0, 4);
  if (related.length) {
    $('related').classList.remove('hidden');
    $('related-list').innerHTML = related.map(p => postRow(p, categories, { summary: false })).join('');
  }
}

main().catch(err => {
  console.error(err);
  $('post-title').textContent = t('blog.loadFailed');
  $('post-body').innerHTML = `<p>${esc(err.message)}。<a href="blog.html">${t('blog.backToList')}</a></p>`;
});
