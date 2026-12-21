// 網誌共用：依目前語言挑文章版本、文章列。
// 同一篇文章的中英文版共用 base（la-pompe-basics.md / la-pompe-basics.en.md）。
import { lang, t, pick, shortDate, esc } from './i18n.js';

/** 每篇文章只留一個版本：優先目前語言，沒有就用另一種語言（標上 foreign） */
export function localizePosts(posts) {
  const groups = new Map();
  posts.forEach(p => {
    const base = p.base ?? p.slug;
    if (!groups.has(base)) groups.set(base, []);
    groups.get(base).push({ ...p, base, lang: p.lang ?? 'zh' });
  });
  return [...groups.values()].map(versions => {
    const mine = versions.find(v => v.lang === lang);
    const shown = mine ?? versions[0];
    const other = versions.find(v => v !== shown);
    return { ...shown, foreign: !mine, otherSlug: other?.slug ?? null };
  }).sort((a, b) => b.date.localeCompare(a.date));
}

export const categoryLabel = (categories, id) => pick(categories.find(c => c.id === id))?.label ?? id;

export const postUrl =slug => `post.html?slug=${encodeURIComponent(slug)}`;

/** 網誌列表與首頁共用的一列：日期｜標題＋分類＋摘要 */
export function postRow(post, categories, { summary = true } = {}) {
  const tag = post.foreign ? ` <span class="tag">${t(post.lang === 'en' ? 'blog.enOnly' : 'blog.zhOnly')}</span>` : '';
  return `
    <li>
      <time datetime="${post.date}">${shortDate(post.date)}</time>
      <div>
        <a href="${postUrl(post.slug)}">${esc(post.title)}</a>${tag}
        <span class="meta"> · ${esc(categoryLabel(categories, post.category))}</span>
        ${summary && post.summary ? `<p class="muted">${esc(post.summary)}</p>` : ''}
      </div>
    </li>`;
}
