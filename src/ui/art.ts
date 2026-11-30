// 絵はすべてコード製の SVG（画像ファイルは持たない）。
// おふろ = やさしい 色の タイル。みず = 青（水面に 波）。くうき = あわ。いわ = 灰色の 石。数字 = 猫の 顔（盤の ふち）。

export const INK = '#3b2a3c';
export const TILE = ['#fbf1dc', '#eaf3e6', '#f6e7ee', '#e6eef8'];
export const EDGE = '#7a5c43';
export const STAGE = '#dfd0ae';
const CAT_COLORS = ['#fff6e6', '#f6c88a', '#e6e1ee', '#d9c2a3'];
const WATER = '#8fd0ee';
const WATER_DEEP = '#6fbbe0';
const WATER_EDGE = '#4a98c2';
const wrap = (w: number, h: number, body: string, cls = ''): string => `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true" class="${cls}">${body}</svg>`;

/** みずの 1 マス（0,0 〜 t,t）。top = おふろの みずの いちばん うえ（水面に 波）。bad = ルールに あわない。fixed = はじめから ある */
export function waterCell(t: number, top: boolean, bad = false, fixed = false): string {
  const fill = bad ? '#f4c3b6' : WATER;
  let o = `<rect x="0" y="0" width="${t}" height="${t}" fill="${fill}" />`;
  if (top) {
    const y = t * 0.2;
    const a = t * 0.07;
    o += `<path d="M0 ${y} q${t * 0.125} ${-a * 2} ${t * 0.25} 0 t${t * 0.25} 0 t${t * 0.25} 0 t${t * 0.25} 0 V0 H0 Z" fill="${bad ? '#fbe3dc' : '#e9f7fd'}" />`;
    o += `<path d="M0 ${y} q${t * 0.125} ${-a * 2} ${t * 0.25} 0 t${t * 0.25} 0 t${t * 0.25} 0 t${t * 0.25} 0" fill="none" stroke="${bad ? '#c4553e' : WATER_EDGE}" stroke-width="${Math.max(1, t * 0.05)}" stroke-linecap="round" />`;
  }
  o += `<path d="M${t * 0.2} ${t * 0.62} q${t * 0.1} ${-t * 0.09} ${t * 0.2} 0 t${t * 0.2} 0" fill="none" stroke="${bad ? '#d9705a' : WATER_DEEP}" stroke-width="${Math.max(1, t * 0.045)}" stroke-linecap="round" stroke-opacity="0.8" />`;
  if (fixed) o += pin(t, bad ? '#c4553e' : WATER_EDGE);
  return o;
}
/** はじめから きまって いる しるし（右下の 小さな 点） */
const pin = (t: number, col: string): string => `<circle cx="${t * 0.84}" cy="${t * 0.84}" r="${Math.max(2, t * 0.075)}" fill="${col}" />`;

/** くうきの しるし: あわ */
export function bubbleCell(t: number, color = '#b7a47e', bad = false, fixed = false): string {
  const c = bad ? '#d9705a' : color;
  const cx = t / 2;
  const cy = t / 2;
  const r = t * 0.17;
  let o = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${c}" stroke-width="${Math.max(1.4, t * 0.06)}" />`;
  o += `<circle cx="${cx - r * 0.38}" cy="${cy - r * 0.4}" r="${r * 0.22}" fill="${c}" fill-opacity="0.7" />`;
  o += `<circle cx="${cx + r * 1.5}" cy="${cy + r * 1.2}" r="${r * 0.38}" fill="none" stroke="${c}" stroke-width="${Math.max(1, t * 0.04)}" stroke-opacity="0.7" />`;
  if (fixed) o += pin(t, c);
  return o;
}

/** いわ 1 マス */
export function rockCell(t: number): string {
  const p = t * 0.1;
  return (
    `<path d="M${p} ${t * 0.78} Q${p * 0.8} ${t * 0.42} ${t * 0.3} ${t * 0.28} Q${t * 0.5} ${t * 0.12} ${t * 0.7} ${t * 0.25} Q${t - p * 0.6} ${t * 0.4} ${t - p} ${t * 0.78} Q${t * 0.5} ${t * 0.9} ${p} ${t * 0.78} Z" fill="#a9a39a" stroke="#6f6a63" stroke-width="${Math.max(1.2, t * 0.05)}" stroke-linejoin="round" />` +
    `<path d="M${t * 0.32} ${t * 0.4} q${t * 0.1} ${-t * 0.1} ${t * 0.2} -${t * 0.02}" fill="none" stroke="#d6d1c8" stroke-width="${Math.max(1, t * 0.05)}" stroke-linecap="round" />`
  );
}

/** 猫の 顔の 数字（ふちの かず）。state: done = そろった（金）/ over = 合わない。? = かくれた かず */
export function clueCat(t: number, label: string, variant: number, state: 'normal' | 'done' | 'over' | 'hint' = 'normal'): string {
  const col = state === 'done' ? '#ffe39a' : state === 'hint' ? '#ffd9a8' : CAT_COLORS[variant % CAT_COLORS.length]!;
  const stroke = state === 'over' ? '#c4553e' : state === 'done' ? '#b98a1e' : state === 'hint' ? '#e8841a' : '#7a6a58';
  const s = t * 0.4;
  const cx = t / 2;
  const cy = t * 0.56;
  const sw = Math.max(1, t * 0.05);
  let o = `<path d="M${cx - s * 0.98} ${cy - s * 0.1} L${cx - s * 0.86} ${cy - s * 1.18} L${cx - s * 0.1} ${cy - s * 0.78} Z M${cx + s * 0.98} ${cy - s * 0.1} L${cx + s * 0.86} ${cy - s * 1.18} L${cx + s * 0.1} ${cy - s * 0.78} Z" fill="${col}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" />`;
  o += `<circle cx="${cx}" cy="${cy}" r="${s}" fill="${col}" stroke="${stroke}" stroke-width="${sw}" />`;
  o += `<text x="${cx}" y="${cy + s * 0.06}" text-anchor="middle" dominant-baseline="central" font-size="${t * (label === '?' ? 0.52 : 0.5)}" font-weight="800" fill="${state === 'over' ? '#c4553e' : INK}">${label}</text>`;
  return o;
}

/** ヘルプ・凡例用の 絵（100×100 の 1 マス） */
export function pieceSvg(kind: string, cls = 'lg-svg'): string {
  const T = 100;
  const bg = `<rect x="2" y="2" width="96" height="96" rx="16" fill="${TILE[0]}" stroke="${EDGE}" stroke-width="5" />`;
  const clip = `<clipPath id="pc"><rect x="3" y="3" width="94" height="94" rx="15" /></clipPath>`;
  let body = '';
  if (kind === 'water') body = clip + bg + `<g clip-path="url(#pc)">${waterCell(T, true)}</g>`;
  else if (kind === 'air') body = bg + bubbleCell(T, '#b8a077');
  else if (kind === 'clue') body = bg + clueCat(T, '3', 0);
  else if (kind === 'rock') body = bg + rockCell(T);
  else if (kind === 'hidden') body = bg + clueCat(T, '?', 1);
  else if (kind === 'fixed') body = clip + bg + `<g clip-path="url(#pc)">${waterCell(T, true, false, true)}</g>`;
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
// あそびかたと ホームの 絵の 例。ぜんぶ ルールどおり。
const EXAMPLE = mini(4, 4, [0, 0, 1, 1, 0, 0, 1, 1, 2, 2, 1, 3, 2, 2, 3, 3], [1, 2, 0, 2]);
const HERO = mini(5, 5, [0, 0, 1, 1, 1, 0, 0, 1, 2, 2, 3, 3, 3, 2, 2, 3, 3, 4, 4, 2, 5, 5, 4, 4, 4], [1, 2, 2, 1, 1, 1]);
/** 小さな 盤の 絵（おふろ・みず・ふちの 数） */
function miniBoard(m: Mini, s: number, x0: number, y0: number, water: boolean, clues: boolean): string {
  let o = '';
  const g = clues ? s : 0;
  const ox = x0;
  const oy = y0 + g;
  for (let i = 0; i < m.w * m.h; i++) {
    const r = Math.floor(i / m.w);
    const c = i % m.w;
    o += `<rect x="${ox + c * s}" y="${oy + r * s}" width="${s}" height="${s}" fill="${TILE[m.rm[i]! % 4]}" />`;
  }
  if (water)
    for (let i = 0; i < m.w * m.h; i++) {
      if (m.sol[i] !== '#') continue;
      const up = i >= m.w && m.sol[i - m.w] === '#' && m.rm[i - m.w] === m.rm[i];
      o += `<g transform="translate(${ox + (i % m.w) * s} ${oy + Math.floor(i / m.w) * s})">${waterCell(s, !up)}</g>`;
    }
  const sw = Math.max(1.4, s * 0.09);
  for (let i = 0; i < m.w * m.h; i++) {
    const r = Math.floor(i / m.w);
    const c = i % m.w;
    if (c < m.w - 1 && m.rm[i] !== m.rm[i + 1]) o += `<path d="M${ox + (c + 1) * s} ${oy + r * s} v${s}" stroke="${EDGE}" stroke-width="${sw}" stroke-linecap="round" />`;
    if (r < m.h - 1 && m.rm[i] !== m.rm[i + m.w]) o += `<path d="M${ox + c * s} ${oy + (r + 1) * s} h${s}" stroke="${EDGE}" stroke-width="${sw}" stroke-linecap="round" />`;
  }
  o += `<rect x="${ox}" y="${oy}" width="${m.w * s}" height="${m.h * s}" rx="${s * 0.15}" fill="none" stroke="${EDGE}" stroke-width="${sw * 1.4}" />`;
  if (clues) {
    for (let c = 0; c < m.w; c++) o += `<g transform="translate(${ox + c * s} ${y0})">${clueCat(s, String(m.ck[c]), c)}</g>`;
    for (let r = 0; r < m.h; r++) o += `<g transform="translate(${ox + m.w * s} ${oy + r * s})">${clueCat(s, String(m.rk[r]), r + 1)}</g>`;
  }
  return o;
}

/** あそびかた用: 4×4 の 小さな 例 */
export function demoSvg(): string {
  const s = 22;
  const o = `<rect x="2" y="2" width="116" height="116" rx="12" fill="${STAGE}" />${miniBoard(EXAMPLE, s, 8, 4, true, true)}`;
  return `<svg viewBox="0 0 120 120" class="demo" aria-hidden="true">${o}</svg>`;
}

/** アプリアイコン: おふろの 水と 猫 */
export function iconSvg(): string {
  let o = `<rect width="100" height="100" fill="#f6f5ef" />`;
  o += `<rect x="6" y="6" width="88" height="88" rx="18" fill="${STAGE}" />`;
  o += `${miniBoard(EXAMPLE, 16, 10, 9, true, true)}`;
  return o;
}

/** ホームの 絵: ゆらゆら する 5×5 の おふろ（CSS） */
export function heroHtml(): string {
  const s = 46;
  let o = `<rect x="6" y="6" width="288" height="288" rx="26" fill="${STAGE}" stroke="#cdb98f" stroke-width="6" />`;
  o += `<g class="hero-tw">${miniBoard(HERO, s, 12, 12, true, true)}</g>`;
  return `<div class="hero" role="img" aria-label="おふろと みずと 猫の 絵"><svg class="hero-svg" viewBox="0 0 300 300">${o}</svg></div>`;
}
