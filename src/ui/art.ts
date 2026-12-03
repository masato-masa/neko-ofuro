// 絵はすべてコード製の SVG（画像ファイルは持たない）。
// おふろ = 目地つきの タイル + 木の ふち。みず = 湯（グラデーション・水面の 波・あわ）。くうき = しゃぼん玉。
// いわ = 石。かず = 猫の 顔（毛なみの グラデーション・ほっぺ・耳）。質感は グラデ・ハイライト・粒状テクスチャ・SVG フィルタで 出す。
import { THEMES, type Theme } from './theme.ts';

export const INK = '#3b2a3c';
const TH0 = THEMES[0]!;

/** 2 色の 中間（k = 0 で a、1 で b） */
export function mix(a: string, b: string, k: number): string {
  const p = (s: string, i: number): number => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  const c = (i: number): string => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k).toString(16).padStart(2, '0');
  return `#${c(0)}${c(1)}${c(2)}`;
}

const FUR: [string, string, string][] = [
  ['#fffaf0', '#efd9b9', '#a98a68'], // クリーム
  ['#fde0b0', '#eeaa62', '#b7752f'], // ちゃとら
  ['#f6f3fb', '#cfc8e0', '#8e86a8'], // はいいろ
  ['#ecd8b8', '#c6a47a', '#86684a'], // きじとら
];
const SPECIAL: Record<string, [string, string, string]> = {
  done: ['#fff6cf', '#f7d56a', '#b98a1e'],
  hint: ['#fff0d6', '#ffbf78', '#e8841a'],
  over: ['#fff0ed', '#f5aea3', '#c4553e'],
};

/** どの SVG からも 使う 共通の 定義（body に 1 回だけ 足す） */
export function installDefs(): void {
  if (typeof document === 'undefined' || document.getElementById('ofuro-defs')) return;
  const fur = (id: string, c: [string, string, string]): string => `<radialGradient id="${id}" cx=".5" cy=".3" r=".8"><stop offset="0" stop-color="${c[0]}"/><stop offset=".65" stop-color="${c[1]}"/><stop offset="1" stop-color="${mix(c[1], c[2], 0.35)}"/></radialGradient>`;
  const d = document.createElement('div');
  d.innerHTML = `<svg id="ofuro-defs" width="0" height="0" style="position:absolute;pointer-events:none" aria-hidden="true"><defs>
    ${FUR.map((c, i) => fur(`fur${i}`, c)).join('')}${Object.entries(SPECIAL).map(([k, c]) => fur(`fur-${k}`, c)).join('')}
    <radialGradient id="bubG" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset=".72" stop-color="#d9f1ff" stop-opacity=".28"/><stop offset="1" stop-color="#8ccff2" stop-opacity=".7"/></radialGradient>
    <linearGradient id="rockG" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#d4cfc5"/><stop offset=".55" stop-color="#a5a097"/><stop offset="1" stop-color="#76716a"/></linearGradient>
    <linearGradient id="wgM" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${TH0.water[0]}"/><stop offset=".55" stop-color="${TH0.water[1]}"/><stop offset="1" stop-color="${TH0.water[2]}"/></linearGradient>
    <linearGradient id="barrel" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${TH0.woodLo}"/><stop offset=".18" stop-color="${TH0.wood}"/><stop offset=".42" stop-color="${TH0.woodHi}"/><stop offset=".72" stop-color="${TH0.wood}"/><stop offset="1" stop-color="${TH0.woodLo}"/></linearGradient>
    <linearGradient id="hoop" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a9097"/><stop offset=".3" stop-color="#e6e9ec"/><stop offset=".55" stop-color="#b3b8be"/><stop offset="1" stop-color="#6f757c"/></linearGradient>
    <linearGradient id="tubWater" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${TH0.water[0]}"/><stop offset="1" stop-color="${TH0.water[1]}"/></linearGradient>
    <filter id="woodf" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.45" numOctaves="3" seed="7" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 .25  0 0 0 0 .13  0 0 0 0 .05  0 0 0 -2.2 1.35" result="g"/><feComposite in="g" in2="SourceGraphic" operator="in" result="gi"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="gi"/></feMerge></filter>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>
    <filter id="steamf" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
  </defs></svg>`;
  document.body.appendChild(d.firstElementChild!);
}

const wrap = (w: number, h: number, body: string, cls = ''): string => `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true" class="${cls}">${body}</svg>`;

// ---- 粒状テクスチャ（一度だけ 作る タイル。盤の タイルの 上に 重ねる） ----
let noiseUrl = '';
export function noiseImage(): string {
  if (noiseUrl || typeof document === 'undefined') return noiseUrl;
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const x = c.getContext('2d');
  if (!x) return '';
  const img = x.createImageData(96, 96);
  let s = 12345;
  for (let i = 0; i < 96 * 96; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const v = (s >>> 24) / 255;
    const dark = v < 0.5;
    img.data[i * 4] = dark ? 90 : 255;
    img.data[i * 4 + 1] = dark ? 70 : 255;
    img.data[i * 4 + 2] = dark ? 50 : 255;
    img.data[i * 4 + 3] = Math.round((dark ? (0.5 - v) * 2 : (v - 0.5) * 2) ** 2 * 14);
  }
  x.putImageData(img, 0, 0);
  noiseUrl = c.toDataURL('image/png');
  return noiseUrl;
}

// ---- 盤の タイル・みず ----

/** タイル 1 マス（目地 + 角丸の タイル + ハイライト）。tint = 0〜3 */
export function tileCell(x: number, y: number, t: number, tint: number, th: Theme): string {
  const gi = Math.max(0.6, t * 0.032);
  const r = Math.max(2, t * 0.1);
  return (
    `<rect x="${x}" y="${y}" width="${t}" height="${t}" fill="${th.grout}" />` +
    `<rect x="${x + gi}" y="${y + gi}" width="${t - gi * 2}" height="${t - gi * 2}" rx="${r}" fill="url(#tl${tint})" />` +
    `<path d="M${x + gi + r} ${y + gi + 0.6} H${x + t - gi - r}" stroke="#fff" stroke-opacity=".65" stroke-width="${Math.max(1, t * 0.035)}" stroke-linecap="round" fill="none" />`
  );
}

/** 盤の 水 1 マス（絶対座標）。gid = その おふろの 水の グラデーション。top = 水面。 */
export function waterBoardCell(x: number, y: number, t: number, o: { top: boolean; bad: boolean; fixed: boolean; gid: string; th: Theme; phase: number; k: number; lit: boolean; anim: boolean }): string {
  const { th } = o;
  const bad = o.bad;
  let s = `<rect x="${x}" y="${y}" width="${t + 0.6}" height="${t + 0.6}" fill="${bad ? '#f7cfc4' : `url(#${o.gid})`}" />`;
  // 水の 中の ゆらぎの 線（マスごとに すこし ずらす）
  const off = ((o.k * 37) % 5) * 0.035 * t;
  s += `<path d="M${x + t * 0.14 + off} ${y + t * 0.64} q${t * 0.09} ${-t * 0.08} ${t * 0.18} 0 t${t * 0.18} 0 t${t * 0.18} 0" fill="none" stroke="${bad ? '#e08a76' : '#ffffff'}" stroke-opacity="${bad ? 0.7 : 0.38}" stroke-width="${Math.max(1, t * 0.04)}" stroke-linecap="round" />`;
  if (o.lit) s += `<rect x="${x + t * 0.1}" y="${y + t * (o.top ? 0.36 : 0.14)}" width="${Math.max(1.5, t * 0.06)}" height="${t * (o.top ? 0.34 : 0.5)}" rx="${t * 0.03}" fill="#fff" fill-opacity=".3" />`;
  if (o.top) {
    const y0 = t * 0.2;
    const a = t * 0.065;
    const seg = t * 0.25;
    const wave = (yy: number, n: number): string => `M0 ${yy}` + `q${seg / 2} ${-a * 2} ${seg} 0` + `t${seg} 0`.repeat(n - 1);
    const dur = o.anim ? `animation-delay:${-o.phase}ms;--wl:${t * 0.5}px;` : '';
    const cls = o.anim ? ' wv' : '';
    const edge = bad ? '#c4553e' : th.edge;
    s +=
      `<svg x="${x}" y="${y}" width="${t}" height="${t * 0.55}" overflow="hidden" style="overflow:hidden">` +
      `<g class="wv2${o.anim ? ' wvb' : ''}" style="${dur}"><path d="${wave(y0 + t * 0.1, 6)}" fill="none" stroke="${th.foam}" stroke-opacity=".75" stroke-width="${Math.max(1.2, t * 0.06)}" stroke-linecap="round" /></g>` +
      `<g class="wv1${cls}" style="${dur}"><path d="${wave(y0, 6)} V0 H0 Z" fill="${bad ? '#fdeae4' : th.foam}" fill-opacity=".92" /><path d="${wave(y0, 6)}" fill="none" stroke="${edge}" stroke-width="${Math.max(1.3, t * 0.055)}" stroke-linecap="round" /></g>` +
      `</svg>`;
  }
  if (o.fixed) s += `<circle cx="${x + t * 0.84}" cy="${y + t * 0.84}" r="${Math.max(2.2, t * 0.085)}" fill="#fff" stroke="${bad ? '#c4553e' : th.edge}" stroke-width="${Math.max(1.2, t * 0.04)}" />`;
  return s;
}

/** みずの 1 マス（0,0 〜 t,t）。あそびかた・ヘルプ・小さな 盤の 絵用（動かない） */
export function waterCell(t: number, top: boolean, bad = false, fixed = false, th: Theme = TH0): string {
  const g = bad ? '#f7cfc4' : 'url(#wgM)';
  let o = `<rect x="0" y="0" width="${t}" height="${t}" fill="${g}" />`;
  o += `<path d="M${t * 0.16} ${t * 0.64} q${t * 0.1} ${-t * 0.08} ${t * 0.2} 0 t${t * 0.2} 0 t${t * 0.2} 0" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="${Math.max(1, t * 0.045)}" stroke-linecap="round" />`;
  if (top) {
    const y = t * 0.2;
    const a = t * 0.065;
    const q = `M0 ${y} q${t * 0.125} ${-a * 2} ${t * 0.25} 0 t${t * 0.25} 0 t${t * 0.25} 0 t${t * 0.25} 0`;
    o += `<path d="${q} V0 H0 Z" fill="${bad ? '#fdeae4' : th.foam}" fill-opacity=".92" />`;
    o += `<path d="${q}" fill="none" stroke="${bad ? '#c4553e' : th.edge}" stroke-width="${Math.max(1, t * 0.055)}" stroke-linecap="round" />`;
  }
  if (fixed) o += `<circle cx="${t * 0.84}" cy="${t * 0.84}" r="${Math.max(2, t * 0.085)}" fill="#fff" stroke="${bad ? '#c4553e' : th.edge}" stroke-width="${Math.max(1, t * 0.04)}" />`;
  return o;
}

/** くうきの しるし: しゃぼん玉 */
export function bubbleCell(t: number, color = '', bad = false, fixed = false, th: Theme = TH0): string {
  const c = bad ? '#d9705a' : color || th.edge;
  const cx = t / 2;
  const cy = t / 2;
  const r = t * 0.24;
  const sw = Math.max(1.2, t * 0.05);
  let o = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color ? c : 'url(#bubG)'}" fill-opacity="${color ? 0.12 : 1}" stroke="${c}" stroke-width="${sw}" stroke-opacity=".85" />`;
  o += `<path d="M${cx - r * 0.62} ${cy - r * 0.1} A${r * 0.66} ${r * 0.66} 0 0 1 ${cx - r * 0.1} ${cy - r * 0.62}" fill="none" stroke="#fff" stroke-width="${Math.max(1.4, t * 0.06)}" stroke-linecap="round" stroke-opacity=".95" />`;
  o += `<circle cx="${cx + r * 0.48}" cy="${cy + r * 0.5}" r="${Math.max(0.9, r * 0.12)}" fill="#fff" fill-opacity=".9" />`;
  o += `<circle cx="${cx + r * 1.42}" cy="${cy + r * 1.1}" r="${r * 0.3}" fill="none" stroke="${c}" stroke-width="${Math.max(1, t * 0.035)}" stroke-opacity=".6" />`;
  if (fixed) o += `<circle cx="${t * 0.84}" cy="${t * 0.84}" r="${Math.max(2, t * 0.07)}" fill="${c}" />`;
  return o;
}

/** いわ 1 マス */
export function rockCell(t: number): string {
  const p = t * 0.08;
  const sw = Math.max(1.2, t * 0.045);
  return (
    `<ellipse cx="${t * 0.5}" cy="${t * 0.86}" rx="${t * 0.4}" ry="${t * 0.07}" fill="#000" fill-opacity=".14" />` +
    `<path d="M${p} ${t * 0.8} Q${p * 0.6} ${t * 0.42} ${t * 0.28} ${t * 0.26} Q${t * 0.5} ${t * 0.1} ${t * 0.72} ${t * 0.24} Q${t - p * 0.5} ${t * 0.4} ${t - p} ${t * 0.8} Q${t * 0.5} ${t * 0.92} ${p} ${t * 0.8} Z" fill="url(#rockG)" stroke="#625d56" stroke-width="${sw}" stroke-linejoin="round" />` +
    `<path d="M${t * 0.3} ${t * 0.42} q${t * 0.1} ${-t * 0.12} ${t * 0.22} -${t * 0.04}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="${Math.max(1, t * 0.05)}" stroke-linecap="round" />` +
    `<path d="M${t * 0.52} ${t * 0.5} l${t * 0.08} ${t * 0.16} l${-t * 0.1} ${t * 0.1}" fill="none" stroke="#5a554e" stroke-opacity=".55" stroke-width="${Math.max(1, t * 0.035)}" stroke-linecap="round" stroke-linejoin="round" />`
  );
}

// ---- 猫 ----

/** 猫の 頭（耳・毛・ほっぺ・目）。face: none / happy（とじ目）/ open */
export function catHead(cx: number, cy: number, s: number, fur: string, stroke: string, sw: number, face: 'none' | 'happy' | 'open', detail: boolean): string {
  const ear = '#f6b4ba';
  const ex = s * 0.9;
  const ey = s * 1.16;
  let o = `<ellipse cx="${cx}" cy="${cy + s * 0.92}" rx="${s * 0.86}" ry="${s * 0.12}" fill="#000" fill-opacity=".1" />`;
  o += `<path d="M${cx - s * 0.98} ${cy - s * 0.1} L${cx - ex} ${cy - ey} L${cx - s * 0.12} ${cy - s * 0.82} Z M${cx + s * 0.98} ${cy - s * 0.1} L${cx + ex} ${cy - ey} L${cx + s * 0.12} ${cy - s * 0.82} Z" fill="${fur}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" />`;
  o += `<path d="M${cx - s * 0.8} ${cy - s * 0.44} L${cx - s * 0.74} ${cy - s * 0.94} L${cx - s * 0.3} ${cy - s * 0.7} Z M${cx + s * 0.8} ${cy - s * 0.44} L${cx + s * 0.74} ${cy - s * 0.94} L${cx + s * 0.3} ${cy - s * 0.7} Z" fill="${ear}" fill-opacity=".9" />`;
  o += `<ellipse cx="${cx}" cy="${cy}" rx="${s * 1.04}" ry="${s * 0.93}" fill="${fur}" stroke="${stroke}" stroke-width="${sw}" />`;
  o += `<path d="M${cx - s * 0.6} ${cy - s * 0.62} q${s * 0.22} ${-s * 0.18} ${s * 0.48} -${s * 0.1}" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="${sw * 1.1}" stroke-linecap="round" />`;
  if (detail) {
    o += `<circle cx="${cx - s * 0.62}" cy="${cy + s * 0.26}" r="${s * 0.2}" fill="#ff9aa6" fill-opacity=".42" /><circle cx="${cx + s * 0.62}" cy="${cy + s * 0.26}" r="${s * 0.2}" fill="#ff9aa6" fill-opacity=".42" />`;
    const ey2 = cy - s * 0.2;
    if (face === 'happy') o += `<path d="M${cx - s * 0.52} ${ey2} q${s * 0.17} ${-s * 0.22} ${s * 0.34} 0 M${cx + s * 0.18} ${ey2} q${s * 0.17} ${-s * 0.22} ${s * 0.34} 0" fill="none" stroke="${INK}" stroke-width="${Math.max(1.2, s * 0.09)}" stroke-linecap="round" />`;
    else if (face === 'open') o += `<ellipse cx="${cx - s * 0.36}" cy="${ey2}" rx="${s * 0.11}" ry="${s * 0.15}" fill="${INK}" /><ellipse cx="${cx + s * 0.36}" cy="${ey2}" rx="${s * 0.11}" ry="${s * 0.15}" fill="${INK}" /><circle cx="${cx - s * 0.32}" cy="${ey2 - s * 0.05}" r="${s * 0.035}" fill="#fff" /><circle cx="${cx + s * 0.4}" cy="${ey2 - s * 0.05}" r="${s * 0.035}" fill="#fff" />`;
    if (face !== 'none') {
      const ny = cy + s * 0.08;
      o += `<path d="M${cx - s * 0.1} ${ny} h${s * 0.2} l${-s * 0.1} ${s * 0.1} Z" fill="#ef8f9a" /><path d="M${cx} ${ny + s * 0.1} q${-s * 0.12} ${s * 0.16} ${-s * 0.26} ${s * 0.04} M${cx} ${ny + s * 0.1} q${s * 0.12} ${s * 0.16} ${s * 0.26} ${s * 0.04}" fill="none" stroke="${INK}" stroke-opacity=".75" stroke-width="${Math.max(1, s * 0.05)}" stroke-linecap="round" />`;
    }
  }
  return o;
}

/** 猫の 顔の 数字（ふちの かず）。state: done = そろった（金）/ over = 合わない / hint。? = かくれた かず */
export function clueCat(t: number, label: string, variant: number, state: 'normal' | 'done' | 'over' | 'hint' = 'normal'): string {
  const v = variant % FUR.length;
  const fur = state === 'normal' ? `url(#fur${v})` : `url(#fur-${state})`;
  const stroke = state === 'normal' ? FUR[v]![2] : SPECIAL[state]![2];
  const s = t * 0.4;
  const cx = t / 2;
  const cy = t * 0.57;
  const sw = Math.max(1.1, t * 0.045);
  const big = t >= 34;
  let o = '';
  if (state === 'done') o += `<circle cx="${cx}" cy="${cy}" r="${s * 1.32}" fill="#ffe27a" fill-opacity=".5" />`;
  o += catHead(cx, cy, s, fur, stroke, sw, 'happy', big);
  // 数字は 白い ふくらみ（口もと）に のせる。小さな 盤でも 読める
  const py = big ? cy + s * 0.3 : cy + s * 0.08;
  o += `<ellipse cx="${cx}" cy="${py}" rx="${s * (big ? 0.7 : 0.78)}" ry="${s * (big ? 0.52 : 0.68)}" fill="#fff" fill-opacity="${state === 'done' ? 0.75 : 0.88}" />`;
  const fs = t * (big ? 0.4 : 0.52) * (label === '?' ? 0.95 : 1);
  o += `<text x="${cx}" y="${py + fs * 0.04}" text-anchor="middle" dominant-baseline="central" font-size="${fs}" font-weight="800" fill="${state === 'over' ? '#c4553e' : INK}" font-family="inherit">${label}</text>`;
  return o;
}

/** 湯あがりの 猫（クリアで おふろごとに 出る）。頭に タオル。水に つかって いる */
export function bathCat(t: number, variant: number, th: Theme): string {
  const v = variant % FUR.length;
  const s = t * 0.4;
  const cx = t / 2;
  const cy = t * 0.46;
  const sw = Math.max(1.1, t * 0.04);
  let o = catHead(cx, cy, s, `url(#fur${v})`, FUR[v]![2], sw, 'happy', true);
  o += `<path d="M${cx - s * 0.58} ${cy - s * 0.74} q${s * 0.58} ${-s * 0.34} ${s * 1.16} 0 l${s * 0.04} ${s * 0.22} q${-s * 0.62} ${-s * 0.3} ${-s * 1.24} 0 Z" fill="#fff" stroke="#d6cfc4" stroke-width="${sw * 0.8}" stroke-linejoin="round" /><path d="M${cx - s * 0.5} ${cy - s * 0.66} q${s * 0.5} ${-s * 0.26} ${s} 0" fill="none" stroke="${th.edge}" stroke-opacity=".7" stroke-width="${sw}" />`;
  // 水が あごから 下を かくす
  o += `<path d="M${cx - s * 1.3} ${cy + s * 0.36} q${s * 0.32} ${-s * 0.12} ${s * 0.65} 0 t${s * 0.65} 0 t${s * 0.65} 0 t${s * 0.65} 0 V${cy + s * 1.2} H${cx - s * 1.3} Z" fill="${th.water[1]}" fill-opacity=".86" /><path d="M${cx - s * 1.3} ${cy + s * 0.36} q${s * 0.32} ${-s * 0.12} ${s * 0.65} 0 t${s * 0.65} 0 t${s * 0.65} 0 t${s * 0.65} 0" fill="none" stroke="${th.edge}" stroke-width="${sw}" stroke-linecap="round" />`;
  return o;
}

/** ヘルプ・凡例用の 絵（100×100 の 1 マス） */
export function pieceSvg(kind: string, cls = 'lg-svg', th: Theme = TH0): string {
  const T = 100;
  const bg = `<rect x="3" y="3" width="94" height="94" rx="16" fill="${th.tiles[0]}" stroke="${th.wood}" stroke-width="6" />`;
  const clip = `<clipPath id="pc"><rect x="4" y="4" width="92" height="92" rx="14" /></clipPath>`;
  let body = '';
  if (kind === 'water') body = clip + bg + `<g clip-path="url(#pc)">${waterCell(T, true, false, false, th)}</g>`;
  else if (kind === 'air') body = bg + bubbleCell(T, '', false, false, th);
  else if (kind === 'clue') body = bg + clueCat(T, '3', 0);
  else if (kind === 'rock') body = bg + rockCell(T);
  else if (kind === 'hidden') body = bg + clueCat(T, '?', 1);
  else if (kind === 'fixed') body = clip + bg + `<g clip-path="url(#pc)">${waterCell(T, true, false, true, th)}</g>`;
  return wrap(100, 100, body, cls);
}

interface Mini {
  w: number;
  h: number;
  rm: number[];
  sol: string; // '#' みず
  rk: number[];
  ck: number[];
}
const mini = (w: number, h: number, rm: number[], lv: number[]): Mini => {
  const rows = lv.map((_, r) => [...new Set(rm.map((x, i) => (x === r ? Math.floor(i / w) : -1)).filter((y) => y >= 0))].sort((a, b) => a - b));
  const sol = rm.map((r, i) => (r >= 0 && rows[r]!.length - rows[r]!.indexOf(Math.floor(i / w)) <= lv[r]! ? '#' : '.')).join('');
  const rk = Array.from({ length: h }, (_, y) => [...Array(w).keys()].filter((x) => sol[y * w + x] === '#').length);
  const ck = Array.from({ length: w }, (_, x) => [...Array(h).keys()].filter((y) => sol[y * w + x] === '#').length);
  return { w, h, rm, sol, rk, ck };
};
// あそびかたの 絵の 例。ぜんぶ ルールどおり。
const EXAMPLE = mini(4, 4, [0, 0, 1, 1, 0, 0, 1, 1, 2, 2, 1, 3, 2, 2, 3, 3], [1, 2, 0, 2]);
/** 小さな 盤の 絵（おふろ・みず・ふちの 数） */
function miniBoard(m: Mini, s: number, x0: number, y0: number, th: Theme, clues: boolean): string {
  let o = '';
  const g = clues ? s : 0;
  const ox = x0;
  const oy = y0 + g;
  for (let i = 0; i < m.w * m.h; i++) o += `<rect x="${ox + (i % m.w) * s}" y="${oy + Math.floor(i / m.w) * s}" width="${s}" height="${s}" fill="${th.tiles[m.rm[i]! % 4]}" />`;
  for (let i = 0; i < m.w * m.h; i++) {
    if (m.sol[i] !== '#') continue;
    const up = i >= m.w && m.sol[i - m.w] === '#' && m.rm[i - m.w] === m.rm[i];
    o += `<g transform="translate(${ox + (i % m.w) * s} ${oy + Math.floor(i / m.w) * s})">${waterCell(s, !up, false, false, th)}</g>`;
  }
  const sw = Math.max(1.4, s * 0.1);
  let e = '';
  for (let i = 0; i < m.w * m.h; i++) {
    const r = Math.floor(i / m.w);
    const c = i % m.w;
    if (c < m.w - 1 && m.rm[i] !== m.rm[i + 1]) e += `M${ox + (c + 1) * s} ${oy + r * s} v${s}`;
    if (r < m.h - 1 && m.rm[i] !== m.rm[i + m.w]) e += `M${ox + c * s} ${oy + (r + 1) * s} h${s}`;
  }
  o += `<path d="${e}" stroke="${th.wood}" stroke-width="${sw}" stroke-linecap="round" fill="none" />`;
  o += `<rect x="${ox}" y="${oy}" width="${m.w * s}" height="${m.h * s}" rx="${s * 0.15}" fill="none" stroke="${th.wood}" stroke-width="${sw * 1.3}" />`;
  if (clues) {
    for (let c = 0; c < m.w; c++) o += `<g transform="translate(${ox + c * s} ${y0})">${clueCat(s, String(m.ck[c]), c)}</g>`;
    for (let r = 0; r < m.h; r++) o += `<g transform="translate(${ox + m.w * s} ${oy + r * s})">${clueCat(s, String(m.rk[r]), r + 1)}</g>`;
  }
  return o;
}

/** あそびかた用: 4×4 の 小さな 例 */
export function demoSvg(th: Theme = TH0): string {
  const s = 22;
  const o = `<rect x="2" y="2" width="116" height="116" rx="14" fill="#fff" stroke="${th.grout}" stroke-width="2" />${miniBoard(EXAMPLE, s, 8, 4, th, true)}`;
  return `<svg viewBox="0 0 120 120" class="demo" aria-hidden="true">${o}</svg>`;
}

/** アプリアイコン: 桶の おふろに 猫 */
export function iconSvg(): string {
  const th = TH0;
  let o = `<defs><radialGradient id="fi" cx=".5" cy=".3" r=".8"><stop offset="0" stop-color="#fffaf0"/><stop offset=".65" stop-color="#efd9b9"/><stop offset="1" stop-color="#d9bf9b"/></radialGradient><linearGradient id="iw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${th.water[0]}"/><stop offset="1" stop-color="${th.water[2]}"/></linearGradient><linearGradient id="ib" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${th.woodLo}"/><stop offset=".4" stop-color="${th.woodHi}"/><stop offset="1" stop-color="${th.woodLo}"/></linearGradient></defs>`;
  o += `<rect width="100" height="100" fill="#f6f5ef" /><rect x="4" y="4" width="92" height="92" rx="22" fill="#fdf5e2" />`;
  o += `<path d="M16 54 H84 L79 86 Q78 90 74 90 H26 Q22 90 21 86 Z" fill="url(#ib)" /><path d="M18 64 H82 M20 77 H80" stroke="#cfd4d8" stroke-width="3.2" />`;
  o += `<ellipse cx="50" cy="54" rx="34" ry="8" fill="${th.woodLo}" /><ellipse cx="50" cy="55" rx="31" ry="6.4" fill="url(#iw)" />`;
  o += `<g transform="translate(50 42)">${catHead(0, 0, 17, 'url(#fi)', '#a98a68', 1.6, 'happy', true)}</g>`;
  o += `<path d="M18 56 q8 -4 16 0 t16 0 t16 0 t16 0 V68 H18 Z" fill="${th.water[1]}" fill-opacity=".9" /><path d="M18 56 q8 -4 16 0 t16 0 t16 0 t16 0" fill="none" stroke="${th.edge}" stroke-width="1.8" stroke-linecap="round" />`;
  o += `<circle cx="22" cy="28" r="4" fill="none" stroke="#9fd8f5" stroke-width="1.6" /><circle cx="79" cy="22" r="3" fill="none" stroke="#9fd8f5" stroke-width="1.4" />`;
  return o;
}

// ---- 世界の 絵 ----

/** 桶の おふろ（ホームの 絵・ワールドの 小さな 絵）。fill = 水の 高さ 0〜1。cat = 猫を のせる */
export function tubSvg(th: Theme, o: { w: number; cat?: boolean; fill?: number; steam?: boolean; cls?: string; filter?: boolean }): string {
  const W = 300;
  const H = 250;
  const fill = o.fill ?? 1;
  const wy = 124 + (1 - fill) * 38; // 水面の 高さ
  const barrel = `M44 118 Q150 150 256 118 L246 222 Q244 236 230 238 L70 238 Q56 236 54 222 Z`;
  let s = '';
  if (o.steam) {
    s += `<g class="h-steam" filter="url(#steamf)" fill="#fff">`;
    for (let i = 0; i < 4; i++) s += `<ellipse class="st st${i}" cx="${96 + i * 36}" cy="${96}" rx="16" ry="22" />`;
    s += `</g>`;
  }
  s += `<ellipse cx="150" cy="238" rx="104" ry="10" fill="#000" fill-opacity=".1" />`;
  s += `<ellipse cx="150" cy="120" rx="108" ry="30" fill="${th.woodLo}" />`;
  s += `<ellipse cx="150" cy="${wy}" rx="98" ry="23" fill="url(#tubWater)" />`;
  s += `<ellipse cx="150" cy="${wy}" rx="98" ry="23" fill="none" stroke="${th.edge}" stroke-width="1.5" stroke-opacity=".5" />`;
  s += `<g class="h-rip"><ellipse cx="190" cy="${wy + 4}" rx="22" ry="5" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2" /><ellipse cx="108" cy="${wy + 2}" rx="16" ry="3.6" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2" /></g>`;
  if (o.cat) {
    s += `<g transform="translate(150 ${wy - 22})"><g class="h-cat">${catHead(0, 0, 36, 'url(#fur0)', '#a98a68', 2.4, 'happy', true)}<path d="M-21 -26 q21 -14 42 0 l1.5 8 q-22.500 -11 -45 0 Z" fill="#fff" stroke="#d6cfc4" stroke-width="2" stroke-linejoin="round" /><path d="M-18 -23 q18 -10 36 0" fill="none" stroke="${th.edge}" stroke-opacity=".7" stroke-width="2" /></g></g>`;
    s += `<path d="M52 ${wy + 1} Q150 ${wy + 36} 248 ${wy + 1} Q150 ${wy + 27} 52 ${wy + 1} Z" fill="${th.water[1]}" fill-opacity=".9" />`;
    s += `<path d="M64 ${wy + 6} Q150 ${wy + 32} 236 ${wy + 6}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2" stroke-linecap="round" />`;
  }
  s += `<path d="${barrel}" fill="url(#barrel)" ${o.filter === false ? '' : 'filter="url(#woodf)"'} />`;
  for (let i = 1; i < 7; i++) {
    const x1 = 44 + i * 30.3;
    s += `<path d="M${x1} 135 L${54 + i * 28.8} 238" stroke="${th.woodLo}" stroke-opacity=".38" stroke-width="1.6" />`;
  }
  s += `<path d="M47 150 Q150 182 253 150 L252 164 Q150 196 48 164 Z" fill="url(#hoop)" /><path d="M50 202 Q150 230 250 202 L249 214 Q150 242 51 214 Z" fill="url(#hoop)" />`;
  s += `<path d="M50 152 Q150 184 250 152" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.6" />`;
  s += `<path d="M44 118 Q150 150 256 118" fill="none" stroke="${th.woodHi}" stroke-width="4" stroke-linecap="round" />`;
  s += `<path d="M44 118 Q150 150 256 118" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.4" transform="translate(0 -1.5)" />`;
  s += `<ellipse cx="150" cy="120" rx="108" ry="30" fill="none" stroke="${th.woodHi}" stroke-width="3.4" stroke-opacity=".0" />`;
  if (o.cat) {
    for (const [bx, by, r, d] of [[84, 100, 7, 0], [220, 92, 5, 1], [238, 112, 3.5, 2], [66, 118, 4, 3]] as const) s += `<circle class="h-bub b${d}" cx="${bx}" cy="${by}" r="${r}" fill="url(#bubG)" stroke="#8ccff2" stroke-width="1.3" />`;
  }
  return `<svg class="${o.cls ?? 'tub-svg'}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${s}</svg>`;
}

/** ホームの 絵: 桶に つかる 猫（湯気・あわ・ゆらぎ） */
export function heroHtml(): string {
  return `<div class="hero" role="img" aria-label="桶の おふろに つかる 猫">${tubSvg(TH0, { w: 300, cat: true, steam: true, cls: 'hero-svg' })}</div>`;
}

/** ワールドの 小さな おふろの 絵（一覧の 見出し）。fill = 進み具合 */
export function worldIcon(th: Theme, fill: number): string {
  const wy = 22.4 - fill * 1.6;
  return (
    `<svg class="world-icon" viewBox="0 0 44 40" aria-hidden="true">` +
    `<ellipse cx="22" cy="37" rx="15" ry="2" fill="#000" fill-opacity=".1" />` +
    `<ellipse cx="22" cy="21.500" rx="16" ry="4.400" fill="${th.woodLo}" />` +
    (fill > 0 ? `<ellipse cx="22" cy="${wy - 0.6}" rx="14" ry="3.400" fill="${th.water[1]}" /><ellipse cx="22" cy="${wy - 0.6}" rx="14" ry="3.400" fill="none" stroke="${th.edge}" stroke-opacity=".6" stroke-width=".8" />` : '') +
    `<path d="M6 21.500 Q22 28 38 21.500 L36 34 Q35.500 36 33 36 H11 Q8.500 36 8 34 Z" fill="${th.wood}" />` +
    `<path d="M7 28 Q22 33.500 37 28" fill="none" stroke="${th.woodHi}" stroke-width="1.6" stroke-opacity=".85" />` +
    `<path d="M6 21.500 Q22 28 38 21.500" fill="none" stroke="${th.woodHi}" stroke-width="2" stroke-linecap="round" />` +
    (fill > 0 ? `<circle cx="30" cy="13" r="2.200" fill="#fff" fill-opacity=".85" /><circle cx="14" cy="11" r="1.600" fill="#fff" fill-opacity=".7" />` : '') +
    `</svg>`
  );
}
