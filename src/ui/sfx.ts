// 効果音は WebAudio で合成する（音声ファイルを持たない）。URL に ?mute を付けると鳴らさない。
import { settings } from './storage.ts';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const forceMute = typeof location !== 'undefined' && new URLSearchParams(location.search).has('mute');
let on = !forceMute && settings.sfx();

export const isOn = (): boolean => on;
export function setOn(v: boolean): void {
  on = v && !forceMute;
  settings.setSfx(v);
}

function audio(): AudioContext | null {
  if (!on) return null;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 20;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;
      master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(comp).connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

const last: Record<string, number> = {};
const gate = (k: string, ms: number): boolean => {
  const n = performance.now();
  if (n - (last[k] ?? -1e9) < ms) return false;
  last[k] = n;
  return true;
};

function tone(freq: number, dur: number, type: OscillatorType, vol: number, at = 0, slideTo?: number, lp = 0): void {
  const c = audio();
  if (!c || !master) return;
  const t0 = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  if (lp) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lp;
    o.connect(f).connect(g);
  } else o.connect(g);
  g.connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.03);
}

const buzz = (ms: number | number[]): void => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* 無視 */
  }
};

let noiseBuf: AudioBuffer | null = null;
/** 水しぶきの もと（ホワイトノイズを フィルタに とおす） */
function noise(dur: number, vol: number, at: number, from: number, to: number, q = 1, type: BiquadFilterType = 'bandpass'): void {
  const c = audio();
  if (!c || !master) return;
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.5), c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t0 = c.currentTime + at;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t0);
  f.frequency.exponentialRampToValueAtTime(Math.max(60, to), t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.012, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t0);
  src.stop(t0 + dur + 0.03);
}

/** 水の しずく: 気泡の 共鳴（音が すばやく 上がる）+ 小さな しぶき */
function drop(f: number, vol: number, at = 0): void {
  tone(f, 0.16, 'sine', vol, at, f * 1.9, 3600);
  tone(f * 2.02, 0.07, 'sine', vol * 0.25, at, f * 3, 5000);
}
/** ベルの ような 音（部分音を 重ねる） */
function bell(f: number, vol: number, at: number, dur = 0.9): void {
  tone(f, dur, 'sine', vol, at, 0, 5200);
  tone(f * 2.76, dur * 0.5, 'sine', vol * 0.28, at, 0, 6000);
  tone(f * 5.4, dur * 0.25, 'sine', vol * 0.1, at, 0, 7000);
}
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];

export const sfx = {
  /** みずを おいた（ぽちゃん。ふえるほど 音階で 上がる） */
  puddle(k = 0): void {
    if (!gate('puddle', 25)) return;
    const f = 300 * Math.pow(2, PENTA[k % PENTA.length]! / 12);
    drop(f, 0.1);
    noise(0.07, 0.035, 0, 3200, 900, 0.8);
    buzz(6);
  },
  /** 消した（みずが ひく「すっ」） */
  erase(): void {
    if (!gate('erase', 30)) return;
    tone(380, 0.1, 'sine', 0.05, 0, 190, 1800);
    noise(0.09, 0.02, 0, 2400, 500, 0.7);
    buzz(3);
  },
  /** くうきの しるし（しゃぼん玉の ぷくっ） */
  dry(): void {
    if (!gate('dry', 30)) return;
    tone(640, 0.09, 'sine', 0.06, 0, 980, 3200);
    tone(1300, 0.04, 'triangle', 0.025, 0.07, 1700, 4200);
    buzz(4);
  },
  /** ルール違反が ふえた（やさしい「ぼこっ」） */
  wrong(): void {
    if (!gate('wrong', 250)) return;
    tone(210, 0.12, 'triangle', 0.05, 0, 130, 900);
    tone(160, 0.16, 'triangle', 0.04, 0.09, 105, 800);
    buzz(14);
  },
  back(): void {
    if (!gate('back', 30)) return;
    tone(420, 0.09, 'sine', 0.045, 0, 250, 2000);
    noise(0.07, 0.015, 0, 2000, 600, 0.7);
  },
  hint(): void {
    bell(880, 0.06, 0, 0.5);
    bell(1318.5, 0.055, 0.1, 0.6);
    buzz(10);
  },
  /** 画面の ボタン（ちいさな こつん） */
  ui(): void {
    if (!gate('ui', 40)) return;
    tone(520, 0.05, 'sine', 0.035, 0, 420, 2600);
    buzz(3);
  },
  /** クリアの ★ ひとつ */
  star(i = 0): void {
    bell(659.25 * Math.pow(2, PENTA[i * 2]! / 12), 0.07, 0, 0.7);
    buzz(8);
  },
  /** できあがり（しずくの アルペジオ + ベル + 湯の ざわめき） */
  clear(): void {
    [0, 2, 4, 7, 9, 12, 16].forEach((st2, i) => drop(392 * Math.pow(2, st2 / 12), 0.07, i * 0.075));
    [0, 4, 7, 12].forEach((st2, i) => bell(523.25 * Math.pow(2, st2 / 12), 0.05, 0.45 + i * 0.12, 1.2));
    noise(0.9, 0.012, 0.1, 4200, 1200, 0.6);
    buzz([30, 40, 60]);
  },
};
