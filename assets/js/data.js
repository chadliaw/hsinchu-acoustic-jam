// 載入 data/songs.json、data/event.json 與每首歌的 .abc 譜檔
import { parseKey, keyName } from './music.js';

async function fetchText(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`無法載入 ${path}（HTTP ${res.status}）`);
  return res.text();
}

export async function loadData() {
  const [songsJson, event] = await Promise.all([
    fetchText('data/songs.json').then(JSON.parse),
    fetchText('data/event.json').then(JSON.parse),
  ]);
  const songs = await Promise.all(songsJson.songs.map(async song => {
    const abc = await fetchText(song.abcFile);
    const k = parseKey(abc);
    return { ...song, abc, originalKey: keyName(k.tonic, k.minor) };
  }));
  // 本期曲目排在前面，其餘曲庫接在後面
  const order = id => { const i = event.setlist.indexOf(id); return i === -1 ? Infinity : i; };
  songs.sort((a, b) => order(a.id) - order(b.id));
  return { songs, event };
}
