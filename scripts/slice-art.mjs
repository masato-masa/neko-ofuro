// ChatGPT に描かせた透明 PNG のシート（assets-src/）を、使う単位の WebP に切り出す。  npm run art
//
// シートの縁には、背景抜きで残った小さなノイズ片（赤・黄の点）がある。
// アルファが十分ある画素を連結成分に分け、小さな成分を消してから切る。
// 切り出しは各ピースをアルファの外接矩形で切り、共通の縮尺で透明な正方形（または共通の枠）に置く。

import sharp from 'sharp';
import { mkdirSync, statSync, readdirSync } from 'node:fs';

const OUT = 'public/art';
mkdirSync(OUT, { recursive: true });

/** 連結成分（8 近傍）。アルファ > thr の画素を対象にする */
function label(data, w, h, thr) {
  const lab = new Int32Array(w * h);
  const comps = [];
  const stack = [];
  for (let s = 0; s < w * h; s++) {
    if (lab[s] || data[s * 4 + 3] <= thr) continue;
    const id = comps.length + 1;
    const c = { id, area: 0, x0: w, y0: h, x1: 0, y1: 0, sx: 0, sy: 0 };
    lab[s] = id;
    stack.push(s);
    while (stack.length) {
      const p = stack.pop();
      const x = p % w;
      const y = (p / w) | 0;
      c.area++;
      c.sx += x;
      c.sy += y;
      if (x < c.x0) c.x0 = x;
      if (x > c.x1) c.x1 = x;
      if (y < c.y0) c.y0 = y;
      if (y > c.y1) c.y1 = y;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx;
          if (lab[q] || data[q * 4 + 3] <= thr) continue;
          lab[q] = id;
          stack.push(q);
        }
      }
    }
    comps.push(c);
  }
  return { lab, comps };
}

/** 小さな成分を消した RGBA を返す（残す成分の周り 4px は、なめらかな縁のために残す） */
async function load(file, minArea) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const { lab, comps } = label(data, w, h, 40);
  const keep = comps.filter((c) => c.area >= minArea);
  const ok = new Uint8Array(comps.length + 1);
  for (const c of keep) ok[c.id] = 1;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (ok[lab[i]]) mask[i] = 1;
  // 4px 膨らませる（横→縦の分離型）
  const R = 4;
  const tmp = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let last = -1e9;
    for (let x = 0; x < w; x++) if (mask[y * w + x]) last = x, tmp[y * w + x] = 1; else if (x - last <= R) tmp[y * w + x] = 1;
    last = 1e9;
    for (let x = w - 1; x >= 0; x--) if (mask[y * w + x]) last = x; else if (last - x <= R) tmp[y * w + x] = 1;
  }
  const dil = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    let last = -1e9;
    for (let y = 0; y < h; y++) if (tmp[y * w + x]) last = y, dil[y * w + x] = 1; else if (y - last <= R) dil[y * w + x] = 1;
    last = 1e9;
    for (let y = h - 1; y >= 0; y--) if (tmp[y * w + x]) last = y; else if (last - y <= R) dil[y * w + x] = 1;
  }
  for (let i = 0; i < w * h; i++) if (!dil[i]) data[i * 4 + 3] = 0;
  return { data, w, h, keep };
}

const crop = (img, c, pad = 0) => {
  const x0 = Math.max(0, c.x0 - pad);
  const y0 = Math.max(0, c.y0 - pad);
  const x1 = Math.min(img.w - 1, c.x1 + pad);
  const y1 = Math.min(img.h - 1, c.y1 + pad);
  return sharp(img.data, { raw: { width: img.w, height: img.h, channels: 4 } }).extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 });
};
const webp = (s, file, q = 88) => s.webp({ quality: q, alphaQuality: 92, effort: 6 }).toFile(`${OUT}/${file}`);

/** 成分を、与えた領域ごとの外接矩形にまとめる（領域内の成分をぜんぶ含む） */
function regionBox(img, x0, y0, x1, y1) {
  const cs = img.keep.filter((c) => c.sx / c.area >= x0 && c.sx / c.area < x1 && c.sy / c.area >= y0 && c.sy / c.area < y1);
  return {
    cs,
    x0: Math.min(...cs.map((c) => c.x0)),
    y0: Math.min(...cs.map((c) => c.y0)),
    x1: Math.max(...cs.map((c) => c.x1)),
    y1: Math.max(...cs.map((c) => c.y1)),
  };
}

const report = [];

// ---- ofuro-sheet1: 2x2 ----
{
  const img = await load('assets-src/ofuro-sheet1.png', 400);
  const hw = img.w / 2;
  const hh = img.h / 2;
  const q = [regionBox(img, 0, 0, hw, hh), regionBox(img, hw, 0, img.w, hh), regionBox(img, 0, hh, hw, img.h)];
  // 3 枚（猫 2 つ + 空の桶）が共通の縮尺・桶の底そろえ・中央そろえで同じ枠に収まるようにする
  const cw = Math.max(...q.map((b) => b.x1 - b.x0 + 1));
  const ch = Math.max(...q.slice(0, 2).map((b) => b.y1 - b.y0 + 1));
  const W = 560; // 表示は最大 250px 前後。2 倍解像度
  const sc = W / cw;
  const H = Math.round(ch * sc);
  const names = ['tub-cat-happy', 'tub-cat-open', 'tub-empty'];
  for (let i = 0; i < 3; i++) {
    const b = q[i];
    const bw = b.x1 - b.x0 + 1;
    const bh = b.y1 - b.y0 + 1;
    const rw = Math.round(bw * sc);
    const rh = Math.round(bh * sc);
    const buf = await sharp(img.data, { raw: { width: img.w, height: img.h, channels: 4 } })
      .extract({ left: b.x0, top: b.y0, width: bw, height: bh })
      .resize(rw, rh)
      .png()
      .toBuffer();
    const H2 = i < 2 ? H : Math.max(H, rh);
    await webp(
      sharp({ create: { width: W, height: H2, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: buf, left: Math.round((W - rw) / 2), top: H2 - rh }]),
      `${names[i]}.webp`,
    );
    report.push(`${names[i]} ${bw}x${bh} → ${W}x${H2}`);
  }

  // 右下: しゃぼん玉と水滴（個別）
  const parts = img.keep.filter((c) => c.sx / c.area >= hw && c.sy / c.area >= hh);
  const isDrop = (c) => {
    const w = c.x1 - c.x0 + 1;
    const h = c.y1 - c.y0 + 1;
    return h / w > 1.2 || h / w < 0.8;
  };
  const bubs = parts.filter((c) => !isDrop(c)).sort((a, b) => b.area - a.area);
  const drops = parts.filter(isDrop).sort((a, b) => b.area - a.area);
  const SZ = 160;
  const maxSide = Math.max(...parts.map((c) => Math.max(c.x1 - c.x0 + 1, c.y1 - c.y0 + 1)));
  const k = (SZ * 0.96) / maxSide; // 大小の差を保つ共通縮尺
  const put = async (c, name) => {
    const bw = c.x1 - c.x0 + 1;
    const bh = c.y1 - c.y0 + 1;
    const rw = Math.max(1, Math.round(bw * k));
    const rh = Math.max(1, Math.round(bh * k));
    const buf = await crop(img, c).resize(rw, rh).png().toBuffer();
    await webp(
      sharp({ create: { width: SZ, height: SZ, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: buf, gravity: 'centre' }]),
      `${name}.webp`,
      90,
    );
    report.push(`${name} ${bw}x${bh}`);
  };
  for (let i = 0; i < bubs.length; i++) await put(bubs[i], `bub${i}`);
  for (let i = 0; i < drops.length; i++) await put(drops[i], `drop${i}`);
}

// ---- coats-sheet: 3 列 x 2 行 ----
{
  const img = await load('assets-src/coats-sheet.png', 2000);
  const cw = img.w / 3;
  const ch = img.h / 2;
  const boxes = [];
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) boxes.push(regionBox(img, c * cw, r * ch, (c + 1) * cw, (r + 1) * ch));
  const SZ = 192; // 表示は 20〜70px。2 倍解像度
  const maxSide = Math.max(...boxes.flatMap((b) => [b.x1 - b.x0 + 1, b.y1 - b.y0 + 1]));
  const k = (SZ * 0.98) / maxSide;
  for (let i = 0; i < 6; i++) {
    const b = boxes[i];
    const bw = b.x1 - b.x0 + 1;
    const bh = b.y1 - b.y0 + 1;
    const rw = Math.round(bw * k);
    const rh = Math.round(bh * k);
    const buf = await crop(img, b).resize(rw, rh).png().toBuffer();
    await webp(
      sharp({ create: { width: SZ, height: SZ, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: buf, left: Math.round((SZ - rw) / 2), top: Math.round((SZ - rh) / 2) }]),
      `coat${i}.webp`,
    );
    report.push(`coat${i} ${bw}x${bh}`);
  }
}

console.log(report.join('\n'));
let total = 0;
const files = readdirSync(OUT).filter((f) => f.endsWith('.webp'));
for (const f of files) total += statSync(`${OUT}/${f}`).size;
console.log(`${files.length} 枚 / ${(total / 1024).toFixed(1)} KB`);
