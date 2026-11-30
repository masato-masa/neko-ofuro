// 面を 作って src/levels.json に 書く。  npm run levels   （引数なし: 8 ワールドの 候補 → combine を 続けて 走らせる）
//   node --experimental-strip-types scripts/build-levels.ts <1-8>   そのワールドの 候補プール → scripts/lv-w<n>.tmp.json（並列で 走らせて よい）
//   node --experimental-strip-types scripts/build-levels.ts combine  40 面を 通して えらぶ → src/levels.json
// 面の 番号（ワールド・面）→ 種 → 同じ 候補。環境変数は 読まない（同じ コマンドで 同じ 面）。
// 手筋だけで 解ける 候補しか 作らないので、解は かならず ひとつ（solveAll と audit の 実装 B で 確かめる）。
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { RULE_BY_ID, WORLD_TEXT, hintFor, isSolved, levelAllow, puzOf, solveAll, type LevelDef } from '../src/logic.ts';
import { hash2, mulberry32 } from '../src/rng.ts';
import { PLAN } from './plan.ts';
import { hardOf } from './hard.ts';
import { attempt, why } from './gen.ts';

const SEED = 20261130;
const ODDS_W = 8; // 前の 面より でたらめ成功率が 下がる 分の 重み
const T_W = 0.7; // ねらいの 成功率との ずれ
const H_W = 2; // ねらいの 難しさ（面 0〜39 で 等比に ふえる）との ずれ（log）
const GROW = 1.15; // 同じ ワールドの 中で、前の 面より これだけ 難しく したい（重み。条件では ない）
const STEEP = 1.45; // これより 上がる 急な 山は 避ける（重み）
const BIG_W = 6; // 3 行以上の おふろの 割合が ねらい（BIG_T）に 足りない 分の 重み（条件では ない）
const BIG_T = 0.4;
const bigOf = (d: LevelDef): number => {
  const rows: Set<number>[] = [];
  d.rm.forEach((r, i) => {
    if (r < 0) return;
    (rows[r] ??= new Set()).add(Math.floor(i / d.w));
  });
  return rows.filter((x) => x.size >= 3).length / rows.length;
};

interface Cand {
  def: LevelDef;
  hard: number;
  odds: number;
}

const arg = process.argv[2] ?? '';
const here = (f: string): URL => new URL(f, import.meta.url);

function pool(w: number, only = -1): Cand[][] {
  const pl = PLAN[w]!;
  const out: Cand[][] = [];
  for (let j = 0; j < 5; j++) {
    if (only >= 0 && j !== only) continue;
    const rnd = mulberry32(hash2(w * 10 + j + 1, SEED));
    const cands: Cand[] = [];
    const seen = new Set<string>();
    let tries = 0;
    const t0 = Date.now();
    const K = pl.Kface?.[j] ?? pl.K;
    while (cands.length < K && tries < pl.tries) {
      tries++;
      let a: ReturnType<typeof attempt> = null;
      try {
        a = attempt(w, j, pl, rnd);
      } catch {
        why.error = (why.error ?? 0) + 1;
      }
      if (!a) continue;
      const key = a.def.sol + a.def.rm.join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      cands.push({ def: a.def, hard: hardOf(a.def), odds: a.odds });
    }
    if (!cands.length) throw new Error(`W${w + 1}-${j + 1} が 作れない ${JSON.stringify(why)}`);
    console.log(`W${w + 1}-${j + 1} ${pl.sizes[j]!.join('x')} 候補=${cands.length} tries=${tries} ${(Date.now() - t0) / 1000}s 成功率 ${Math.min(...cands.map((c) => c.odds)).toFixed(1)}〜${Math.max(...cands.map((c) => c.odds)).toFixed(1)} 難 ${Math.min(...cands.map((c) => c.hard)).toFixed(0)}〜${Math.max(...cands.map((c) => c.hard)).toFixed(0)}`);
    out.push(cands);
  }
  return out;
}

function combine(): void {
  const load = (w: number): Cand[][] => {
    try {
      return JSON.parse(readFileSync(here(`./lv-w${w}.tmp.json`), 'utf8'));
    } catch {
      return [0, 1, 2, 3, 4].map((j) => JSON.parse(readFileSync(here(`./lv-w${w}.${j + 1}.tmp.json`), 'utf8'))[0] as Cand[]);
    }
  };
  const pools: Cand[][][] = [1, 2, 3, 4, 5, 6, 7, 8].map(load);
  const lv: Cand[][] = pools.flat();
  for (const cs of lv) for (const c of cs) c.hard = hardOf(c.def); // 重みを 変えても 古い 値を 使わない
  const med = (a: number[]): number => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)]!;
  const lo = med(lv[0]!.map((c) => c.odds));
  const hi = med(lv[39]!.map((c) => c.odds));
  const oddsT = (t: number): number => lo + ((hi - lo) * t) / 39;
  // 難しさの ねらい: ワールドごとの 目安（手筋の 重みの 合計）× 同じ ワールドの 中の 上り（0.85〜1.15 倍）
  const HW = [3.6, 5.5, 8, 9.5, 13, 20, 24, 28];
  const hardT = (t: number): number => HW[Math.floor(t / 5)]! * (0.85 + 0.075 * (t % 5));
  const need0 = (t: number): number | undefined => PLAN[Math.floor(t / 5)]!.need[0];
  const unary = (t: number, c: Cand): number => {
    const j = t % 5;
    let u = T_W * Math.abs(c.odds - oddsT(t)) + H_W * Math.abs(Math.log(Math.max(0.5, c.hard) / hardT(t)));
    u += BIG_W * Math.max(0, BIG_T - bigOf(c.def));
    const nd = need0(t);
    if (j > 0 && nd !== undefined && !c.def.use.includes(nd)) u += 3;
    return u;
  };
  const trans = (t: number, a: Cand, b: Cand): number => {
    let c = ODDS_W * Math.max(0, a.odds - b.odds);
    if (t % 5 > 0) {
      c += 12 * Math.max(0, Math.log(a.hard / b.hard));
      c += 8 * Math.max(0, Math.log(b.hard / a.hard) - Math.log(STEEP));
      c += 1.5 * Math.abs(Math.log(b.hard / (a.hard * GROW)));
    }
    return c;
  };
  // 動的計画法: 40 面を 通して 費用が 最小の 並び（同じ 正解は 2 度 使わない）。bad に ある 候補は 使わない
  const bad = new Set<Cand>();
  const dp = (): Cand[] => {
    const best: number[][] = [];
    const from: number[][] = [];
    for (let t = 0; t < 40; t++) {
      best.push([]);
      from.push([]);
      lv[t]!.forEach((c, i) => {
        if (bad.has(c)) {
          best[t]![i] = 1e18;
          from[t]![i] = -1;
          return;
        }
        if (t === 0) {
          best[t]![i] = unary(t, c);
          from[t]![i] = -1;
          return;
        }
        let bv = 1e18;
        let bi = -1;
        lv[t - 1]!.forEach((a, k) => {
          const v = best[t - 1]![k]! + trans(t, a, c);
          if (v < bv) {
            bv = v;
            bi = k;
          }
        });
        best[t]![i] = bv + unary(t, c);
        from[t]![i] = bi;
      });
    }
    let bi = best[39]!.indexOf(Math.min(...best[39]!));
    const out: Cand[] = [];
    for (let t = 39; t >= 0; t--) {
      out[t] = lv[t]![bi]!;
      bi = from[t]![bi]!;
    }
    return out;
  };
  // ヒントが 手筋で 進めなく なる 状態（正解の 一部を 置いた 途中）が ある 候補は 使わない（audit の 乱数に よらず 確かに 避ける）
  const stuck = (c: Cand, t: number): boolean => {
    const d = c.def;
    const p = puzOf(d);
    const allow = levelAllow(Math.floor(t / 5), t % 5);
    const N = d.w * d.h;
    const rnd = mulberry32(hash2(t + 1, 4242));
    for (let r = 0; r < 200; r++) {
      const val = new Int8Array(N);
      for (let sI = 0; sI < p.nS; sI++) if (rnd() < 0.3) for (const i of p.sl[sI]!.cells) val[i] = d.sol[i] === '#' ? 2 : 1;
      for (let g = 0; g < 400 && !isSolved(p, val); g++) {
        const h = hintFor(p, val, d.sol, allow);
        if (h.kind === 'done') break;
        if (h.kind !== 'move' || h.rule < 0) return true;
        for (const x of h.water) val[x] = 2;
        for (const x of h.air) val[x] = 1;
      }
    }
    return false;
  };
  let pick: Cand[] = dp();
  for (let round = 0; round < 60; round++) {
    let again = false;
    pick.forEach((c, t) => {
      if (stuck(c, t)) {
        console.log(`${c.def.id} 手筋で 進めない 状態が ある → 別の 候補へ`);
        bad.add(c);
        again = true;
      }
    });
    if (!again) break;
    pick = dp();
  }
  const seen = new Set<string>();
  for (const c of pick) {
    if (seen.has(c.def.sol)) throw new Error('同じ 正解が 重なった');
    seen.add(c.def.sol);
  }
  const out = [0, 1, 2, 3, 4, 5, 6, 7].map((w) => ({ name: WORLD_TEXT[w]!.name, levels: pick.slice(w * 5, w * 5 + 5).map((c) => c.def) }));
  for (const c of pick) {
    const sols = solveAll(puzOf(c.def), 2);
    if (sols.length !== 1 || sols[0] !== c.def.sol) throw new Error(`${c.def.id} 解が ${sols.length} 個`);
    console.log(`${c.def.id} ${c.def.w}x${c.def.h} おふろ=${Math.max(...c.def.rm) + 1} 数字=${c.def.rk.concat(c.def.ck).filter((x) => x >= 0).length} 難=${c.hard.toFixed(1)} 成功率=${c.odds.toFixed(2)} 3行以上=${(bigOf(c.def) * 100).toFixed(0)}% ${c.def.use.map((r) => RULE_BY_ID[r]!.name).join(',')}`);
  }
  writeFileSync(here('../src/levels.json'), JSON.stringify(out));
  console.log('combined');
}

if (arg === 'combine') combine();
else if (/^[1-8]\.[1-5]$/.test(arg)) {
  const [w, j] = arg.split('.').map(Number) as [number, number];
  writeFileSync(here(`./lv-w${w}.${j}.tmp.json`), JSON.stringify(pool(w - 1, j - 1)));
  console.log('done', JSON.stringify(why));
} else if (/^[1-8]$/.test(arg)) {
  const w = Number(arg) - 1;
  writeFileSync(here(`./lv-w${arg}.tmp.json`), JSON.stringify(pool(w)));
  console.log('done', JSON.stringify(why));
} else {
  // 8 ワールドを 別々の プロセスで 並列に 走らせてから combine
  const procs = [1, 2, 3, 4, 5, 6, 7, 8].map((w) => ({ w, p: execFileSync(process.execPath, ['--experimental-strip-types', 'scripts/build-levels.ts', String(w)], { stdio: 'inherit' }) }));
  void procs;
  execFileSync(process.execPath, ['--experimental-strip-types', 'scripts/build-levels.ts', 'combine'], { stdio: 'inherit' });
}
