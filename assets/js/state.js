// 極簡的共享狀態：樂譜、和弦循環、節拍器都讀同一份「目前曲目 / 移調」設定。
import { parseKey, keyPrefersFlat, keyName, mod12 } from './music.js';

export const INSTRUMENTS = {
  c: { label: 'C', offset: 0, hint: 'inst.c' },
  bb: { label: 'Bb', offset: 2, hint: 'inst.bb' },
  eb: { label: 'Eb', offset: 9, hint: 'inst.eb' }, // hint 是 i18n.js 裡的翻譯 key
};

const listeners = new Set();

export const state = {
  songs: [],        // 由 songs.json + .abc 組成
  songIndex: 0,
  keyShift: 0,      // 音樂會調的升降（實際發聲），-6 ~ +6
  instrument: 'c',  // 樂器記譜調：只影響「譜面顯示」，不影響發聲

  get song() { return this.songs[this.songIndex]; },

  /** 譜面要移調的總半音數（發聲移調 + 樂器記譜位移），收斂在 -6 ~ +6 以免譜面跑太高 */
  get visualShift() {
    const n = mod12(this.keyShift + INSTRUMENTS[this.instrument].offset);
    return n > 6 ? n - 12 : n;
  },

  concertKey() {
    const k = parseKey(this.song.abc);
    return { tonic: mod12(k.tonic + this.keyShift), minor: k.minor };
  },
  writtenKey() {
    const k = parseKey(this.song.abc);
    return { tonic: mod12(k.tonic + this.visualShift), minor: k.minor };
  },
  concertKeyName() { const k = this.concertKey(); return keyName(k.tonic, k.minor); },
  writtenKeyName() { const k = this.writtenKey(); return keyName(k.tonic, k.minor); },
  writtenPrefersFlat() { const k = this.writtenKey(); return keyPrefersFlat(k.tonic, k.minor); },

  set(patch) {
    Object.assign(this, patch);
    listeners.forEach(fn => fn(this, patch));
    syncUrl();
  },
  subscribe(fn) { listeners.add(fn); },
};

// 把目前曲目與移調寫進網址，方便在群組裡分享「Bb 版的 Minor Swing」
function syncUrl() {
  const url = new URL(location.href);
  url.searchParams.set('song', state.song.id);
  state.instrument === 'c' ? url.searchParams.delete('inst') : url.searchParams.set('inst', state.instrument);
  state.keyShift === 0 ? url.searchParams.delete('shift') : url.searchParams.set('shift', state.keyShift);
  history.replaceState(null, '', url);
}

export function readUrlState(songs) {
  const p = new URLSearchParams(location.search);
  const idx = songs.findIndex(s => s.id === p.get('song'));
  const inst = p.get('inst');
  const shift = parseInt(p.get('shift'), 10);
  return {
    songIndex: idx >= 0 ? idx : 0,
    instrument: INSTRUMENTS[inst] ? inst : 'c',
    keyShift: Number.isFinite(shift) ? Math.max(-6, Math.min(6, shift)) : 0,
  };
}
