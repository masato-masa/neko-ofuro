// 猫・桶・しゃぼん玉は ChatGPT で 生成した 画像（public/art/*.webp。scripts/slice-art.mjs で 切り出す）。
// 盤は コード製の SVG: おふろ = 目地つきの タイル + 木の ふち。みず = 湯（グラデーション・水面の 波）。くうき = しゃぼん玉。いわ = 石。
// かず = 猫の 顔の 画像 + 数字。
import { THEMES, type Theme } from './theme.ts';

export const INK = '#3b2a3c';
const TH0 = THEMES[0]!;

/** 2 色の 中間（k = 0 で a、1 で b） */
export function mix(a: string, b: string, k: number): string {
  const p = (s: string, i: number): number => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  const c = (i: number): string => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k).toString(16).padStart(2, '0');
  return `#${c(0)}${c(1)}${c(2)}`;
}

const COATS = 6;
const BUBS = 7;
const DROPS = 3;
/** public/art の 画像の URL */
export const artUrl = (name: string): string => `${import.meta.env.BASE_URL}art/${name}.webp`;
export const bubUrl = (i: number): string => artUrl(`bub${i % BUBS}`);
export const dropUrl = (i: number): string => artUrl(`drop${i % DROPS}`);

/** 画像を 先に 読んでおく（盤を 描きなおしたときに ちらつかない） */
export function preloadArt(): void {
  if (typeof Image === 'undefined') return;
  const names = ['tub-cat-happy', 'tub-cat-open', ...Array.from({ length: COATS }, (_, i) => `coat${i}`), ...Array.from({ length: BUBS }, (_, i) => `bub${i}`), ...Array.from({ length: DROPS }, (_, i) => `drop${i}`)];
  for (const n of names) new Image().src = artUrl(n);
}

/** どの SVG からも 使う 共通の 定義（body に 1 回だけ 足す） */
export function installDefs(): void {
  if (typeof document === 'undefined' || document.getElementById('ofuro-defs')) return;
  const sym = (id: string, href: string): string => `<symbol id="${id}" viewBox="0 0 192 192"><image href="${href}" width="192" height="192"/></symbol>`;
  const d = document.createElement('div');
  d.innerHTML = `<svg id="ofuro-defs" width="0" height="0" style="position:absolute;pointer-events:none" aria-hidden="true"><defs>
    ${Array.from({ length: COATS }, (_, i) => sym(`coat${i}`, artUrl(`coat${i}`))).join('')}
    <radialGradient id="bubG" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset=".72" stop-color="#d9f1ff" stop-opacity=".28"/><stop offset="1" stop-color="#8ccff2" stop-opacity=".7"/></radialGradient>
    <linearGradient id="rockG" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#d4cfc5"/><stop offset=".55" stop-color="#a5a097"/><stop offset="1" stop-color="#76716a"/></linearGradient>
    <linearGradient id="wgM" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${TH0.water[0]}"/><stop offset=".55" stop-color="${TH0.water[1]}"/><stop offset="1" stop-color="${TH0.water[2]}"/></linearGradient>
  </defs></svg>`;
  document.body.appendChild(d.firstElementChild!);
  preloadArt();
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

// ---- 猫（ChatGPT 製の 顔の 画像） ----

/** 猫の 顔の 数字（ふちの かず）。state: done = そろった（金）/ over = 合わない / hint。? = かくれた かず */
export function clueCat(t: number, label: string, variant: number, state: 'normal' | 'done' | 'over' | 'hint' = 'normal'): string {
  const v = variant % COATS;
  const sz = t * 0.94;
  const x = (t - sz) / 2;
  const y = t * 0.03;
  const cx = t / 2;
  let o = '';
  if (state === 'done') o += `<circle cx="${cx}" cy="${t / 2}" r="${t * 0.5}" fill="#ffe27a" fill-opacity=".6" />`;
  else if (state === 'hint') o += `<circle cx="${cx}" cy="${t / 2}" r="${t * 0.49}" fill="#ffbf78" fill-opacity=".4" stroke="#e8841a" stroke-width="${Math.max(1.2, t * 0.05)}" />`;
  else if (state === 'over') o += `<circle cx="${cx}" cy="${t / 2}" r="${t * 0.49}" fill="#ffd9d2" fill-opacity=".7" stroke="#c4553e" stroke-width="${Math.max(1.2, t * 0.05)}" />`;
  o += `<use href="#coat${v}" x="${x}" y="${y}" width="${sz}" height="${sz}" />`;
  // 数字は 口もとの 白いふくらみに のせる（目は かくさない）
  const py = y + sz * 0.8;
  const fs = sz * (label === '?' ? 0.4 : 0.42);
  o += `<ellipse cx="${cx}" cy="${py}" rx="${sz * 0.3}" ry="${sz * 0.16}" fill="#fff" fill-opacity="${state === 'done' ? 0.8 : 0.9}" />`;
  o += `<text x="${cx}" y="${py + fs * 0.04}" text-anchor="middle" dominant-baseline="central" font-size="${fs}" font-weight="800" fill="${state === 'over' ? '#c4553e' : INK}" stroke="#fff" stroke-width="${fs * 0.12}" paint-order="stroke" stroke-linejoin="round" font-family="inherit">${label}</text>`;
  return o;
}

/** 湯あがりの 猫（クリアで おふろごとに 出る）。顔の 画像が 水に つかっている */
export function bathCat(t: number, variant: number, th: Theme): string {
  const v = variant % COATS;
  const sz = t * 0.84;
  const cx = t / 2;
  const sw = Math.max(1.1, t * 0.04);
  const wy = t * 0.6;
  let o = `<use href="#coat${v}" x="${cx - sz / 2}" y="${wy - sz * 0.76}" width="${sz}" height="${sz}" />`;
  // 水が あごから 下を かくす（おわん型）
  const u = t * 0.225;
  const x0 = cx - u * 2;
  const wave = `M${x0} ${wy} q${u / 2} ${-u * 0.3} ${u} 0 t${u} 0 t${u} 0 t${u} 0`;
  const bowl = `${wave} C${cx + u * 2} ${wy + t * 0.34} ${x0} ${wy + t * 0.34} ${x0} ${wy} Z`;
  o += `<path d="${bowl}" fill="${th.water[1]}" fill-opacity=".9" /><path d="${wave}" fill="none" stroke="${th.edge}" stroke-width="${sw}" stroke-linecap="round" />`;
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

// ---- 桶の おふろ（ChatGPT 製の 画像） ----

/** ホームの 絵: 桶に つかる 猫。ときどき 目を ひらく。まわりを あわが ゆれる */
export function heroHtml(): string {
  const img = (cls: string, src: string): string => `<img class="${cls}" src="${src}" alt="" draggable="false" decoding="async">`;
  return (
    `<div class="hero" role="img" aria-label="桶の おふろに つかる 猫">` +
    `<div class="h-cat">${img('hero-img', artUrl('tub-cat-happy'))}${img('hero-img hero-open', artUrl('tub-cat-open'))}</div>` +
    img('h-bub b0', bubUrl(2)) +
    img('h-bub b1', bubUrl(4)) +
    img('h-bub b2', bubUrl(5)) +
    img('h-bub b3', bubUrl(3)) +
    `</div>`
  );
}

/** クリアの カードの 絵（目ぱっちりの 猫） */
export function winArtHtml(): string {
  return `<img class="win-tub" src="${artUrl('tub-cat-open')}" alt="" draggable="false">`;
}

/** ワールドの 小さな おふろの 絵（一覧の 見出し）。fill = 進み具合（ぜんぶ クリアで 色が つく） */
export function worldIcon(fill: number): string {
  return `<img class="world-icon" src="${artUrl('tub-empty')}" alt="" draggable="false" style="--g:${(1 - fill).toFixed(2)}">`;
}
