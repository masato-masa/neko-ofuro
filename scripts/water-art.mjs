// 水の素材（ChatGPT で描いた assets-src/water-body.png・water-top.png）を、盤で使う WebP にする。  node scripts/water-art.mjs
//
// - water-body: お湯の地。上下左右の端を重ねて なじませ、継ぎ目の出ない正方形のタイルにする。
// - water-top: 水面の帯。マゼンタの背景を抜き（半透明のしゃぼん玉は色を戻す）、左右をなじませる。
// どちらも「明るさ」だけの灰色にして保存する。色は ゲームの中で ワールドの水の色に 塗りかえる（art.ts の waterFilter）。
// 灰色は 5% 点 → 0、中央 → 0.33、99% 点 → 1 に そろえる（中央が ワールドの water[1] になる）。

import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const OUT = 'public/art';
mkdirSync(OUT, { recursive: true });

async function raw(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { d: new Float32Array(data), w: info.width, h: info.height };
}

/** マゼンタ地を抜く（P = a·F + (1−a)·M として F と a を戻す） */
function keyMagenta(img) {
  const { d } = img;
  for (let i = 0; i < d.length; i += 4) {
    const m = Math.min(d[i], d[i + 2]) - d[i + 1];
    let a = m <= 0 ? 1 : 1 - m / 255;
    if (a < 0.08) a = 0;
    if (a > 0 && a < 1) {
      d[i] = Math.min(255, Math.max(0, (d[i] - (1 - a) * 255) / a));
      d[i + 2] = Math.min(255, Math.max(0, (d[i + 2] - (1 - a) * 255) / a));
      d[i + 1] = Math.min(255, d[i + 1] / a);
    }
    d[i + 3] = a * 255;
  }
}

function crop(img, x0, y0, w, h) {
  const o = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) o.set(img.d.subarray(((y + y0) * img.w + x0) * 4, ((y + y0) * img.w + x0 + w) * 4), y * w * 4);
  return { d: o, w, h };
}

/** 右端 b 列を 左端 b 列へ 重ねて なじませ、幅 w−b のタイルにする（縦は transpose して使う） */
function seamX(img, b) {
  const w2 = img.w - b;
  const o = new Float32Array(w2 * img.h * 4);
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < w2; x++) {
      const s = (y * img.w + x) * 4;
      const t = (y * w2 + x) * 4;
      if (x < b) {
        const k = x / b; // 0 = 右端の続き、1 = もとの左
        const s2 = (y * img.w + w2 + x) * 4;
        for (let c = 0; c < 4; c++) o[t + c] = img.d[s2 + c] * (1 - k) + img.d[s + c] * k;
      } else for (let c = 0; c < 4; c++) o[t + c] = img.d[s + c];
    }
  }
  return { d: o, w: w2, h: img.h };
}
function transpose(img) {
  const o = new Float32Array(img.d.length);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) for (let c = 0; c < 4; c++) o[(x * img.h + y) * 4 + c] = img.d[(y * img.w + x) * 4 + c];
  return { d: o, w: img.h, h: img.w };
}

/** 明るさの灰色へ（不透明な画素の分布で そろえる） */
function toGray(img, ref) {
  const { d } = img;
  const L = (i) => (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
  let lo, mid, hi;
  if (ref) ({ lo, mid, hi } = ref);
  else {
    const v = [];
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 250) v.push(L(i));
    v.sort((a, b) => a - b);
    lo = v[Math.floor(v.length * 0.05)];
    mid = v[Math.floor(v.length * 0.5)];
    hi = v[Math.floor(v.length * 0.99)];
  }
  for (let i = 0; i < d.length; i += 4) {
    const l = L(i);
    const g = l <= mid ? 0.33 * Math.max(0, (l - lo) / (mid - lo)) : 0.33 + 0.67 * Math.min(1, (l - mid) / (hi - mid));
    d[i] = d[i + 1] = d[i + 2] = g * 255;
  }
  return { lo, mid, hi };
}

async function save(img, file, h) {
  const buf = Buffer.from(Uint8ClampedArray.from(img.d));
  await sharp(buf, { raw: { width: img.w, height: img.h, channels: 4 } })
    .resize({ height: h, kernel: 'lanczos3' })
    .webp({ quality: 88, alphaQuality: 90 })
    .toFile(`${OUT}/${file}.webp`);
  console.log(file, img.w, img.h, '→ h', h);
}

// お湯の地
let body = await raw('assets-src/water-body.png');
body = seamX(body, 110);
body = transpose(seamX(transpose(body), 110));
const ref = toGray(body);
await save(body, 'water-body', 384);

// 水面の帯（水面の線が 上から 24% の高さに 来るように 切る）
let top = await raw('assets-src/water-top.png');
keyMagenta(top);
const y0 = Math.round(top.h * 0.383);
top = crop(top, 0, y0, top.w, Math.round(top.h * 0.612));
top = seamX(top, 130);
toGray(top, ref);
await save(top, 'water-top', 192);
