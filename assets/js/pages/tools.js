// 小工具頁：工具目錄（本站 + 外部）＋ 五度圈、音階查詢、節拍器
import { initLayout, fetchJson, showToast } from '../ui.js';
import { initCircleOfFifths } from '../tools/circle-of-fifths.js';
import { initScaleFinder } from '../tools/scale-finder.js';
import { createMetronome } from '../metronome.js';

initLayout('tools');

function toolCard(t) {
  const external = t.type === 'external';
  return `
    <a href="${t.href}" ${external ? 'target="_blank" rel="noopener noreferrer"' : ''}
       class="group flex flex-col bg-white rounded-3xl p-5 border border-espresso/10 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all">
      <div class="flex items-start justify-between mb-3">
        <div class="w-11 h-11 rounded-2xl ${external ? 'bg-wood/15 text-wood-dark' : 'bg-forest/10 text-forest'} flex items-center justify-center text-xl font-bold">${t.icon ?? '♪'}</div>
        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${external ? 'bg-wood/15 text-wood-dark' : 'bg-forest text-cream'}">${external ? '外部工具 ↗' : '本站原生'}</span>
      </div>
      <h3 class="font-bold text-espresso group-hover:text-wood transition-colors">${t.title}</h3>
      <p class="text-sm text-espresso/70 leading-relaxed mt-1 flex-1">${t.description}</p>
      <div class="flex flex-wrap gap-1.5 mt-3">
        ${(t.tags ?? []).map(tag => `<span class="text-[10px] px-2 py-0.5 rounded-full bg-parchment text-espresso/65">${tag}</span>`).join('')}
        ${t.source ? `<span class="text-[10px] px-2 py-0.5 text-espresso/45">來源：${t.source}</span>` : ''}
      </div>
    </a>`;
}

fetchJson('data/tools.json')
  .then(({ tools }) => { document.getElementById('tool-directory').innerHTML = tools.map(toolCard).join(''); })
  .catch(err => console.error(err));

initCircleOfFifths(document.getElementById('circle-app'));
initScaleFinder(document.getElementById('scale-app'));

const metronome = createMetronome();
document.getElementById('sync-song-bpm').addEventListener('click', async () => {
  try {
    const [{ scores }, { songs }, event] = await Promise.all([
      fetchJson('data/scores.json'), fetchJson('data/songs.json'), fetchJson('data/event.json'),
    ]);
    // 速度：補充資訊（songs.json）優先，其次是譜檔裡的速度
    const list = event.setlist.map(id => {
      const s = scores.find(x => x.id === id);
      const meta = songs.find(x => x.id === id) ?? {};
      return s && { title: meta.title || s.title, bpm: meta.bpm || s.bpm || 100 };
    }).filter(Boolean);
    const box = document.getElementById('bpm-presets');
    box.innerHTML = list.map(s => `<button data-bpm="${s.bpm}" class="px-3 py-1.5 rounded-xl bg-parchment hover:bg-wood/15 text-xs font-semibold border border-espresso/10">${s.title} · ${s.bpm}</button>`).join('');
    box.classList.remove('hidden');
  } catch (err) {
    showToast('曲目資料載入失敗');
  }
});
document.getElementById('bpm-presets').addEventListener('click', e => {
  const b = e.target.closest('[data-bpm]');
  if (!b) return;
  metronome.setBpm(b.dataset.bpm);
  showToast(`已套用：${b.textContent.trim()} BPM`);
});
