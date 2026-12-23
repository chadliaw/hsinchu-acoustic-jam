// 練習播放器：無縫循環、自動跑 12 個調、節拍器、預備拍、播放游標。
// 聲音用 ABCjs 的吉他音色先「算」成一段音訊（每個調一段），再用 AudioContext 的時鐘
// 精準地一段接一段排程，所以循環和換調之間不會有空檔。
import { getAudioContext, atTime } from './audio.js';
import { playClick } from './metronome.js';
import { mod12 } from './music.js';

const SOUNDFONT = 'https://paulrosen.github.io/midi-js-soundfonts/abcjs/';
const LOOKAHEAD = 0.6; // 提前幾秒排下一段

/** 半音數收在 min ~ min+11（預設 -6 ~ +5）：移調後的音域不會離原本太遠 */
export const wrapShift = (n, min = -6) => min + mod12(n - min);

const GUITAR_LOW = 52; // 吉他最低的空弦 E（ABC 寫成 E,）
/** 這個練習最多能往下移幾個半音，還彈得到（不低於吉他最低音）；至少 -6 */
export function lowestShift(abc) {
  const tracks = ABCJS.renderAbc('*', abc)[0].setUpAudio({ chordsOff: true }).tracks;
  const pitches = tracks.flat().filter(e => e.cmd === 'note').map(e => e.pitch);
  return pitches.length ? Math.min(0, Math.max(-6, GUITAR_LOW - Math.min(...pitches))) : -6;
}

/** 把 ABC 的速度改成 bpm（保留原本的拍子單位，例如 Q:3/8=） */
export function withTempo(abc, bpm) {
  if (/^Q:/m.test(abc)) return abc.replace(/^Q:\s*(?:(\d+\/\d+)=)?\d+.*$/m, (m, unit) => `Q:${unit || '1/4'}=${bpm}`);
  return abc.replace(/^K:/m, `Q:1/4=${bpm}\nK:`);
}

/** 一小節幾拍（6/8、9/8、12/8 以附點四分音符為一拍） */
export function beatsPerBar(abc) {
  const m = /^M:\s*(\d+)\/(\d+)/m.exec(abc);
  if (!m) return 4;
  const [n, d] = [parseInt(m[1], 10), parseInt(m[2], 10)];
  return d === 8 && n % 3 === 0 && n > 3 ? n / 3 : n;
}

/**
 * 練習的順序：每個調重複 repeats 次。
 * mode: 'one'（只在目前的調）、'fourths'（五度圈，往上四度：C F B♭ E♭…）、'chromatic'（每次升半音）
 * min：最低移到幾個半音（見 lowestShift），太低的調改成高八度
 */
export function keyPlan(startShift, mode, repeats, min = -6) {
  const step = mode === 'fourths' ? 5 : mode === 'chromatic' ? 1 : 0;
  const keys = step ? Array.from({ length: 12 }, (_, i) => wrapShift(startShift + i * step, min)) : [startShift];
  return keys.flatMap(shift => Array(Math.max(1, repeats)).fill(shift));
}

/**
 * opts:
 *  abc, bpm, plan（每一圈的移調，見 keyPlan）, click, countIn,
 *  onPass(index, shift)：每一圈開始時（換調時更新譜面），回傳那一圈譜面的 noteTimings
 *  onCursor(event | null)：播放游標
 */
export function createPlayer() {
  let session = null;

  function stop() {
    if (!session) return;
    session.alive = false;
    clearTimeout(session.timer);
    cancelAnimationFrame(session.raf);
    session.sources.forEach(s => { try { s.stop(); } catch { /* 已停止 */ } });
    session.out.disconnect();
    session.onCursor?.(null);
    session = null;
  }

  async function start(opts) {
    stop();
    const ac = await getAudioContext();
    const abc = withTempo(opts.abc, opts.bpm);
    const base = ABCJS.renderAbc('*', abc)[0];          // 只拿來產生聲音，不畫出來
    const msPerBar = base.millisecondsPerMeasure();
    const passSec = new ABCJS.TimingCallbacks(base, {}).noteTimings.at(-1).milliseconds / 1000;
    const beats = beatsPerBar(abc);
    const out = ac.createGain();
    out.connect(ac.destination);
    const s = session = {
      alive: true, timer: null, raf: 0, sources: [], out, onCursor: opts.onCursor,
      buffers: new Map(), passes: [], cursorIdx: -1,
    };

    // 每個調的聲音只算一次
    const bufferFor = shift => {
      if (!s.buffers.has(shift)) {
        s.buffers.set(shift, (async () => {
          const synth = new ABCJS.synth.CreateSynth();
          await synth.init({ audioContext: ac, visualObj: base, options: { soundFontUrl: SOUNDFONT, program: 24, midiTranspose: shift } });
          await synth.prime();
          return synth.getAudioBuffer();
        })());
      }
      return s.buffers.get(shift);
    };

    const plan = opts.plan.length ? opts.plan : [0];
    await bufferFor(plan[0]);
    if (plan.length > 1) bufferFor(plan[1 % plan.length]);
    if (!s.alive) return;

    let t = ac.currentTime + 0.12;
    // 預備拍：一小節的節拍器
    if (opts.countIn) {
      const beatSec = msPerBar / 1000 / beats;
      for (let b = 0; b < beats; b++) playClick(ac, t + b * beatSec, b === 0);
      t += beats * beatSec;
    }

    let i = 0;
    const schedule = async () => {
      if (!s.alive) return;
      const shift = plan[i % plan.length];
      const buf = await bufferFor(shift);
      if (!s.alive) return;
      const at = Math.max(t, ac.currentTime + 0.05);
      const src = ac.createBufferSource();
      src.buffer = buf;
      src.connect(out);
      src.start(at);
      s.sources.push(src);
      src.onended = () => { s.sources = s.sources.filter(x => x !== src); };
      if (opts.click) {
        const bars = Math.round(passSec * 1000 / msPerBar);
        const beatSec = msPerBar / 1000 / beats;
        for (let b = 0; b < bars * beats; b++) playClick(ac, at + b * beatSec, b % beats === 0);
      }
      const index = i;
      atTime(ac, at, () => {
        if (!s.alive) return;
        s.passes.push({ at, timings: opts.onPass?.(index, shift) || [] });
        if (s.passes.length > 2) s.passes.shift();
        s.cursorIdx = -1;
      });
      t = at + passSec;
      i++;
      bufferFor(plan[i % plan.length]); // 先把下一個調的聲音算好
      // 很長的練習：聲音很佔記憶體，只留現在和下一個調
      if (passSec > 40) for (const k of s.buffers.keys()) if (k !== shift && k !== plan[i % plan.length]) s.buffers.delete(k);
      s.timer = setTimeout(schedule, Math.max(0, (t - ac.currentTime - LOOKAHEAD) * 1000));
    };
    schedule();

    // 播放游標：看目前這一圈播到第幾毫秒
    const tick = () => {
      if (!s.alive) return;
      const pass = s.passes.at(-1);
      if (pass) {
        const ms = (ac.currentTime - pass.at) * 1000;
        let idx = -1;
        pass.timings.forEach((ev, k) => { if (ev.type === 'event' && ev.milliseconds <= ms) idx = k; });
        if (idx !== s.cursorIdx) { s.cursorIdx = idx; opts.onCursor?.(idx >= 0 ? pass.timings[idx] : null); }
      }
      s.raf = requestAnimationFrame(tick);
    };
    s.raf = requestAnimationFrame(tick);
  }

  return { start, stop, get playing() { return !!session; } };
}
