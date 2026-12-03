// アプリアイコン: ChatGPT 製の「桶の おふろに 猫」の 画像（public/art/tub-cat-happy.webp）を クリーム色の 地に のせる。  npm run icons
import { createRequire } from 'node:module';
const sharp = createRequire(import.meta.url)('sharp');

const BG = '#fdf5e2';
const cat = await sharp('public/art/tub-cat-happy.webp').png().toBuffer();

/** size = 出力の 一辺、k = 絵の 幅の 割合、round = 角丸（地の 余白つき。maskable は 全面） */
async function icon(file, size, k, round) {
  const w = Math.round(size * k);
  const img = await sharp(cat).resize({ width: w, height: w, fit: 'inside' }).toBuffer();
  const meta = await sharp(img).metadata();
  const bg = round
    ? Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" fill="#f6f5ef"/><rect x="${size * 0.04}" y="${size * 0.04}" width="${size * 0.92}" height="${size * 0.92}" rx="${size * 0.22}" fill="${BG}"/></svg>`)
    : Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" fill="${BG}"/></svg>`);
  await sharp(bg)
    .composite([{ input: img, left: Math.round((size - meta.width) / 2), top: Math.round((size - meta.height) / 2) + Math.round(size * 0.02) }])
    .png({ compressionLevel: 9 })
    .toFile(`public/${file}`);
}
await icon('icon-192.png', 192, 0.78, true);
await icon('icon-512.png', 512, 0.78, true);
await icon('apple-touch-icon.png', 180, 0.8, false);
await icon('favicon.png', 64, 0.9, true);
await icon('icon-maskable-512.png', 512, 0.62, false);
console.log('icons done');
