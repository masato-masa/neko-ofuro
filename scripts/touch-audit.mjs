// 320px タッチの 誤爆を ブラウザで 測る（常設の 監査）。純粋な 判定の 大量測定は scripts/touch-sim.ts。
//   node scripts/touch-audit.mjs <url> [面] [回数]   例: node scripts/touch-audit.mjs http://localhost:5433 8-3 200
//   NAIVE=1 を つけると ?naive（最初の 素朴な 方式）を 測る。
// ぶれモデル（仮定）: 狙いの ずれ z0 ~ N(0, σ²)、そのあと 6 歩で AR(1)（ρ=0.8、定常 σ）に ゆれて 離す。
//   盤は 実際の 面。マスは「おなじ おふろの おなじ 行」が いっしょに かわる（スライス）。
//   タップ（みず）: マスの まんなかを 狙って タップ → そのマスの 組だけが みずに なったか
//   ドラッグ（くうきの しるし）: 同じ 行の 4 マス（さわれる マスだけ）を なぞる → ちょうど その 組だけが しるしに なったか
import { launch } from './pw.mjs';
import { readFileSync } from 'node:fs';
const [url = 'http://localhost:5433', id = '8-3', count = '200'] = process.argv.slice(2);
const SIGMAS = (process.env.SIGMAS ?? '5,7').split(',').map(Number);
const q = process.env.NAIVE ? 'naive&mute' : process.env.OLD ? 'old&mute' : 'mute';
const worlds = JSON.parse(readFileSync(new URL('../src/levels.json', import.meta.url), 'utf8'));
const lv = Object.fromEntries(worlds.flatMap((w) => w.levels.map((l) => [l.id, l])))[id];
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

const b = await launch();
const ctx = await b.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const pg = await ctx.newPage();
await pg.goto(`${url}/?${q}#/`);
await pg.evaluate(() => { const d = {}; for (let w = 1; w <= 8; w++) for (let l = 1; l <= 5; l++) d[`${w}-${l}`] = { stars: 1 }; localStorage.setItem('ofuro:v1', JSON.stringify(d)); localStorage.removeItem('ofuro:save:v1'); });
await pg.goto(`${url}/?${q}#/play/${id}`);
await pg.reload();
await pg.waitForSelector('.board');
await pg.waitForTimeout(400);
const cdp = await ctx.newCDPSession(pg);
const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
const geo = await pg.evaluate(() => { const bd = document.querySelector('.board'), r = bd.getBoundingClientRect(); return { x: r.left + +bd.dataset.gx, y: r.top + +bd.dataset.gy, t: +bd.dataset.t, w: +bd.dataset.w, h: +bd.dataset.h }; });
const { w: n, h, t } = geo;
const sk = (i) => `${lv.rm[i]}:${Math.floor(i / lv.w)}`;
const sliceOf = (i) => lv.rm.map((_, j) => j).filter((j) => lv.rm[j] >= 0 && sk(j) === sk(i));
const free = (i) => lv.rm[i] >= 0 && lv.giv[i] === '.' && !sliceOf(i).some((j) => lv.giv[j] !== '.');
const centre = (i) => [geo.x + ((i % n) + 0.5) * t, geo.y + (Math.floor(i / n) + 0.5) * t];
const state = async () => { const s = await pg.evaluate(() => ({ boat: [...document.querySelectorAll('[data-role=puddle]')].map((e) => +e.dataset.cell).sort((a, b) => a - b), water: [...document.querySelectorAll('[data-role=dry]')].map((e) => +e.dataset.cell).sort((a, b) => a - b) })); const f = (a) => a.filter((i) => lv.giv[i] === '.'); return { boat: f(s.boat), water: f(s.water) }; }; // はじめのしるしは 数えない
const undo = async () => { await pg.evaluate(() => { const e = document.querySelector('.undo-btn'); if (!e.disabled) e.click(); }); };
const gesture = async (pts, sigma, r) => {
  const rho = 0.8, k = Math.sqrt(1 - rho * rho);
  let zx = gauss(r) * sigma, zy = gauss(r) * sigma;
  await touch('touchStart', pts[0][0] + zx, pts[0][1] + zy);
  for (const [px, py] of pts.slice(1)) { zx = rho * zx + k * sigma * gauss(r); zy = rho * zy + k * sigma * gauss(r); await touch('touchMove', px + zx, py + zy); }
  await touch('touchEnd', 0, 0);
};
const out = { id, w: n, h, t, naive: !!process.env.NAIVE, tap: {}, drag: {} };
const cells = Array.from({ length: n * h }, (_, i) => i).filter(free);
for (const sigma of SIGMAS) {
  const r = mulberry(1234 + sigma);
  let ok = 0, wrong = 0, none = 0;
  const N = +count;
  for (let a = 0; a < N; a++) {
    const tg = cells[Math.floor(r() * cells.length)];
    const [mx, my] = centre(tg);
    await gesture([[mx, my], ...Array(6).fill([mx, my])], sigma, r);
    await pg.waitForTimeout(6);
    const s = await state();
    const wantT = sliceOf(tg);
    if (JSON.stringify(s.boat) === JSON.stringify(wantT) && !s.water.length) ok++; else if (!s.boat.length && !s.water.length) none++; else wrong++;
    await undo();
    await pg.waitForTimeout(4);
  }
  out.tap[sigma] = { N, ok, wrong, none, okPct: +(100 * ok / N).toFixed(1), wrongPct: +(100 * wrong / N).toFixed(1), nonePct: +(100 * none / N).toFixed(1) };
}
const runs = [];
for (let r0 = 0; r0 < h; r0++) for (let c0 = 0; c0 + 3 < n; c0++) if ([0, 1, 2, 3].every((q) => free(r0 * n + c0 + q))) runs.push([r0, c0]);
await pg.click('.mode-btn[data-brush="1"]');
for (const sigma of SIGMAS) {
  const r = mulberry(99 + sigma);
  let ok = 0, bad = 0;
  const N = +count;
  for (let a = 0; a < N; a++) {
    const [r0, c0] = runs[Math.floor(r() * runs.length)];
    const cs4 = [0, 1, 2, 3].map((k) => r0 * n + c0 + k);
    const want = [...new Set(cs4.flatMap(sliceOf))].sort((a, b) => a - b);
    const pa = centre(cs4[0]), pc = centre(cs4[3]);
    const pts = [];
    for (let k = 0; k <= 8; k++) pts.push([pa[0] + ((pc[0] - pa[0]) * k) / 8, pa[1] + ((pc[1] - pa[1]) * k) / 8]);
    await gesture(pts, sigma, r);
    await pg.waitForTimeout(6);
    const s = await state();
    if (JSON.stringify(s.water) === JSON.stringify(want) && !s.boat.length) ok++; else bad++;
    await undo();
    await pg.waitForTimeout(4);
  }
  out.drag[sigma] = { N, ok, bad, badPct: +(100 * bad / N).toFixed(1) };
}
console.log(JSON.stringify(out));
await b.close();
