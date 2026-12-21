// 網誌文章卡片（網誌列表與首頁「最新文章」共用）
export function postCard(post, categories) {
  const cat = categories.find(c => c.id === post.category);
  return `
    <a href="post.html?slug=${encodeURIComponent(post.slug)}" class="group flex flex-col bg-white rounded-3xl p-6 border border-espresso/10 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all">
      <div class="flex items-center gap-2 text-xs mb-3">
        <span class="px-2.5 py-0.5 rounded-full bg-forest/10 text-forest font-semibold">${cat?.label ?? post.category}</span>
        <span class="text-espresso/50">${post.date}</span>
      </div>
      <h3 class="font-bold text-lg text-espresso group-hover:text-wood transition-colors leading-snug">${post.title}</h3>
      <p class="text-sm text-espresso/70 leading-relaxed mt-2 flex-1">${post.summary}</p>
      <span class="text-xs font-semibold text-wood mt-4">閱讀全文 →</span>
    </a>`;
}
