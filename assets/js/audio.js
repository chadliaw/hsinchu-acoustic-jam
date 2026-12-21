// 全站共用一個 AudioContext（瀏覽器對同時開啟的 AudioContext 數量有限制）。
let ctx = null;

export async function getAudioContext() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') await ctx.resume();
  return ctx;
}

/** 前瞻式排程器：用 setTimeout 粗略喚醒，再以 AudioContext 時鐘精準排程，不會像 setInterval 那樣飄拍。 */
export class Scheduler {
  constructor({ onStep, lookahead = 0.12, interval = 25 }) {
    this.onStep = onStep;          // (time, stepIndex) => 回傳下一步的秒數
    this.lookahead = lookahead;
    this.interval = interval;
    this.timer = null;
    this.running = false;
  }

  async start() {
    const ac = await getAudioContext();
    this.ac = ac;
    this.step = 0;
    this.nextTime = ac.currentTime + 0.06;
    this.running = true;
    this.#tick();
  }

  stop() {
    this.running = false;
    clearTimeout(this.timer);
  }

  #tick() {
    if (!this.running) return;
    while (this.nextTime < this.ac.currentTime + this.lookahead) {
      const dur = this.onStep(this.nextTime, this.step);
      this.nextTime += dur;
      this.step++;
    }
    this.timer = setTimeout(() => this.#tick(), this.interval);
  }
}

export const midiToFreq = m => 440 * Math.pow(2, (m - 69) / 12);

/** 撥弦感音色：鋸齒波 + 低通濾波 + 快速衰減（和弦循環、五度圈、音階查詢共用） */
export function pluck(ac, time, midi, velocity = 1, length = 0.6) {
  const osc = ac.createOscillator();
  const filter = ac.createBiquadFilter();
  const gain = ac.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(midiToFreq(midi), time);
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(2400, time);
  filter.frequency.exponentialRampToValueAtTime(500, time + Math.max(0.1, length));
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(0.12 * velocity, time + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.12, length));
  osc.connect(filter).connect(gain).connect(ac.destination);
  osc.start(time);
  osc.stop(time + length + 0.05);
}

/** 快速試聽：strum=true 為刷和弦，否則依序彈奏 */
export async function playMidi(notes, { strum = true, gap = 0.22, length } = {}) {
  const ac = await getAudioContext();
  const t0 = ac.currentTime + 0.03;
  notes.forEach((n, i) => pluck(ac, t0 + i * (strum ? 0.025 : gap), n, strum ? 0.8 : 1, length ?? (strum ? 1.4 : gap * 1.6)));
}

/** 在指定時間點觸發 UI 更新（與聲音同步） */
export function atTime(ac, time, fn) {
  const delay = Math.max(0, (time - ac.currentTime) * 1000);
  setTimeout(fn, delay);
}
