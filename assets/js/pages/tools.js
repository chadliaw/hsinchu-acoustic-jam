// 小工具頁：工具目錄（本站 + 外部）＋ 五度圈、音階查詢、節拍器
import { initLayout, fetchJson, showToast, scrollToHash } from '../ui.js';
import { initCircleOfFifths } from '../tools/circle-of-fifths.js';
import { initScaleFinder } from '../tools/scale-finder.js';
import { createMetronome } from '../metronome.js';
import { t, pick, esc } from '../i18n.js';

initLayout('tools');

function toolRow(raw) {
  const tool = pick(raw);
  const external = tool.type === 'external';
  return `
    <li><a href="${esc(tool.href)}" ${external ? 'target="_blank" rel="noopener noreferrer"' : ''}>
      <h3>${esc(tool.title)}</h3>
      <span class="side small muted">${t(external ? 'tools.external' : 'tools.native')}</span>
      <p>${esc(tool.description)}</p>
      <span class="tags">${(tool.tags ?? []).map(tag => `<span class="tag">${esc(tag)}</span>`).join('')}${
        tool.source ? `<span class="small muted">${esc(t('tools.source', { src: tool.source }))}</span>` : ''}</span>
    </a></li>`;
}

fetchJson('data/tools.json')
  .then(({ tools }) => { document.getElementById('tool-directory').innerHTML = tools.map(toolRow).join(''); })
  .catch(err => console.error(err))
  .finally(scrollToHash);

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
    box.innerHTML = list.map(s => `<button data-bpm="${s.bpm}" class="btn sm">${esc(s.title)} · ${s.bpm}</button>`).join('');
    box.classList.remove('hidden');
  } catch (err) {
    showToast(t('tools.loadFailed'));
  }
});
document.getElementById('bpm-presets').addEventListener('click', e => {
  const b = e.target.closest('[data-bpm]');
  if (!b) return;
  metronome.setBpm(b.dataset.bpm);
  showToast(t('tools.applied', { name: `${b.textContent.trim()} BPM` }));
});
