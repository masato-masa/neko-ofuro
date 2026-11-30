// タッチ判定（src/ui/touch.ts）を 画面なしで 大量に 測る（常設）。  npm run touchsim
// ぶれモデル（仮定）: 狙いの ずれ z0 ~ N(0, σ²)、そのあと 6 歩で AR(1)（ρ=0.8、定常 σ）に ゆれて 離す。
//   盤は 実際の 面（おふろ・いわ・はじめの しるし つき）。マスは「おなじ おふろの おなじ 行」が いっしょに かわる。
//   タップ（みず）: マスの まんなかを 狙って タップ → そのマスの 組だけが みずに なったか（誤爆 = 別の マスが 変わった、不発 = 何も 変わらない）
//   ドラッグ（くうきの しるし）: 同じ 行の 4 マス（さわれる マスだけ）を 左から 右へ なぞる → ちょうど その 組だけが 塗られたか
// 素朴な 方式（?naive 相当）と 今の 方式を 同じ 乱数で くらべる。
import { readFileSync } from 'node:fs';
import { puzOf, type LevelDef } from '../src/logic.ts';
import { Stroke, TUNES, type Env } from '../src/ui/touch.ts';

const worlds = JSON.parse(readFileSync(new URL('../src/levels.json', import.meta.url), 'utf8')) as { levels: LevelDef[] }[];
const levelById = Object.fromEntries(worlds.flatMap((w) => w.levels.map((l) => [l.id, l])));

const mulberry = (a: number) => () => {
  a |= 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const gauss = (r: () => number): number => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const N = Number(process.env.N ?? 20000);

function run(tuneName: string, sigma: number, kind: 'tap' | 'drag', lv: LevelDef, t: number): { ok: number; wrong: number; none: number } {
  const r = mulberry(1234 + sigma * 7);
  const res = { ok: 0, wrong: 0, none: 0 };
  const P = puzOf(lv);
  const { w: n, h } = lv;
  const free = (i: number): boolean => P.sOf[i]! >= 0 && !P.lock[P.sOf[i]!];
  const sliceCells = (i: number): number[] => P.sl[P.sOf[i]!]!.cells;
  const runs: number[][] = [];
  for (let row = 0; row < h; row++) for (let c0 = 0; c0 + 3 < n; c0++) if ([0, 1, 2, 3].every((q) => free(row * n + c0 + q))) runs.push([0, 1, 2, 3].map((q) => row * n + c0 + q));
  const cells = Array.from({ length: n * h }, (_, i) => i).filter(free);
  for (let a = 0; a < N; a++) {
    const st = new Int8Array(n * h);
    const bv = kind === 'tap' ? 2 : 1;
    const env: Env = {
      t,
      w: n,
      h,
      brush: bv,
      editable: free,
      same: (x, y) => P.sOf[x] === P.sOf[y],
      get: (i) => st[i]!,
      set: (i, v) => void sliceCells(i).forEach((c) => (st[c] = v)),
      tune: { ...TUNES[tuneName.split('+')[0]!]!, ...(process.env.TUNE ? JSON.parse(process.env.TUNE) : {}), ...(tuneName.includes('+') ? JSON.parse(tuneName.split('+')[1]!) : {}) },
    };
    const rho = 0.8;
    const k = Math.sqrt(1 - rho * rho);
    let zx = gauss(r) * sigma;
    let zy = gauss(r) * sigma;
    let want: Set<number>;
    let pts: [number, number][];
    if (kind === 'tap') {
      const i = cells[Math.floor(r() * cells.length)]!;
      const cx = ((i % n) + 0.5) * t;
      const cy = (Math.floor(i / n) + 0.5) * t;
      want = new Set(sliceCells(i));
      pts = [[cx, cy], ...Array.from({ length: 6 }, () => [cx, cy] as [number, number])];
    } else {
      const run4 = runs[Math.floor(r() * runs.length)]!;
      want = new Set(run4.flatMap(sliceCells));
      const row = Math.floor(run4[0]! / n);
      const x0 = ((run4[0]! % n) + 0.5) * t;
      const x1 = ((run4[3]! % n) + 0.5) * t;
      const cy = (row + 0.5) * t;
      pts = Array.from({ length: 9 }, (_, q) => [x0 + ((x1 - x0) * q) / 8, cy] as [number, number]);
    }
    const s = new Stroke(env, pts[0]![0] + zx, pts[0]![1] + zy);
    let last: [number, number] = [pts[0]![0] + zx, pts[0]![1] + zy];
    for (const [px, py] of pts.slice(1)) {
      zx = rho * zx + k * sigma * gauss(r);
      zy = rho * zy + k * sigma * gauss(r);
      last = [px + zx, py + zy];
      s.move(last[0], last[1]);
    }
    const tap = s.up(last[0], last[1]);
    if (tap >= 0) env.set(tap, st[tap] === bv ? 0 : bv);
    const got = Array.from(st, (v, i) => (v === bv ? i : -1)).filter((i) => i >= 0);
    if (got.length === want.size && got.every((v) => want.has(v))) res.ok++;
    else if (!got.length) res.none++;
    else res.wrong++;
  }
  return res;
}
// 面ごと（幅 320px の 画面で ゲームが 選ぶ マスの 大きさ。layout は game.ts と 同じ式: floor(312 / (n + 0.82))）
const IDS = (process.env.IDS ?? '1-1,4-5,8-5').split(',');
const modes = (process.env.MODES ?? 'new').split(',');
console.log(`${N} 回ずつ（σ = 指の ぶれ px）`);
console.log('操作 | 面 | 盤 | t | σ | 方式 | 成功 % | 誤爆 % | 不発 %');
for (const kind of ['tap', 'drag'] as const)
  for (const id of IDS)
    for (const sigma of [5, 7])
      for (const name of modes) {
        const lv = levelById[id]!;
        const t = Number(process.env.T) || Math.min(64, Math.floor(312 / (lv.w + 0.82)));
        const x = run(name, sigma, kind, lv, t);
        const f = (v: number): string => ((100 * v) / N).toFixed(1);
        console.log(`${kind === 'tap' ? 'タップ' : 'なぞり'} | ${id} | ${lv.w}×${lv.h} | ${t} | ${sigma} | ${name} | ${f(x.ok)} | ${f(x.wrong)} | ${f(x.none)}`);
      }
