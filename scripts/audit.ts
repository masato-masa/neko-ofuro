// 監査（npm test）。実装 A（src/logic.ts: 手筋の推論 + 深さ優先）と、まったく別の 実装 B
// （この ファイル: おふろごとに 水位を 順に きめる 全探索）が 一致することを 確かめる。
//   一致させるもの: 解の数（1）・解・でたらめ成功率（BigInt で 正確に 数える）
// そのうえで 面の 並び・各 ワールドの 手筋の 必須性・ヒント完走（途中・まちがいの あと・決定的）・まちがい検出・難しさの 上がり幅を 測る。
import { readFileSync } from 'node:fs';
import { RULE_BY_ID, WORLD_TEXT, errorsOf, hintFor, humanSolve, isSolved, levelAllow, puzOf, randomLog10, solveAll, type LevelDef } from '../src/logic.ts';
import { mulberry32 } from '../src/rng.ts';
import { PLAN } from './plan.ts';
import { hardOf } from './hard.ts';

const worlds = JSON.parse(readFileSync(new URL('../src/levels.json', import.meta.url), 'utf8')) as { name: string; levels: LevelDef[] }[];
const fails: string[] = [];
const ok = (cond: boolean, msg: string): void => {
  if (!cond) fails.push(msg);
};

// ====== 実装 B ======
interface Tank {
  rows: number[]; // うえから の 行番号
  at: number[][]; // 行ごとの マス
}
function tanksB(d: LevelDef): Tank[] {
  const n = Math.max(-1, ...d.rm) + 1;
  const out: Tank[] = [];
  for (let r = 0; r < n; r++) {
    const byRow = new Map<number, number[]>();
    d.rm.forEach((x, i) => {
      if (x !== r) return;
      const y = Math.floor(i / d.w);
      if (!byRow.has(y)) byRow.set(y, []);
      byRow.get(y)!.push(i);
    });
    const rows = [...byRow.keys()].sort((a, b) => a - b);
    out.push({ rows, at: rows.map((y) => byRow.get(y)!) });
  }
  return out;
}
/** おふろ t を 水位 L（したから L 行）に した ときの 水の マス */
const waterAt = (t: Tank, L: number): number[] => t.at.slice(t.rows.length - L).flat();
/** はじめの しるしと あう 水位の 一覧 */
function levelsOk(d: LevelDef, t: Tank): number[] {
  const res: number[] = [];
  for (let L = 0; L <= t.rows.length; L++) {
    const wet = new Set(waterAt(t, L));
    let good = true;
    for (const cs of t.at)
      for (const i of cs) {
        if (d.giv[i] === 'w' && !wet.has(i)) good = false;
        if (d.giv[i] === 'a' && wet.has(i)) good = false;
      }
    if (good) res.push(L);
  }
  return res;
}
/** 全部の 解（'#' / '.' の 文字列）。おおきい おふろから 水位を きめ、行・列の かずで 枝を 切る。 */
function solveB(d: LevelDef, limit = 3): string[] {
  const { w, h } = d;
  const tanks = tanksB(d);
  const order = tanks.map((_, i) => i).sort((a, b) => tanks[b]!.at.flat().length - tanks[a]!.at.flat().length);
  const cand = tanks.map((t) => levelsOk(d, t));
  const rs = new Array<number>(h).fill(0);
  const cs = new Array<number>(w).fill(0);
  // まだ きめて いない おふろが 最大 どれだけ 足せるか
  const remR: number[][] = [];
  const remC: number[][] = [];
  for (let k = 0; k <= order.length; k++) {
    const a = new Array<number>(h).fill(0);
    const b = new Array<number>(w).fill(0);
    for (let q = k; q < order.length; q++)
      for (const i of tanks[order[q]!]!.at.flat()) {
        a[Math.floor(i / w)]!++;
        b[i % w]!++;
      }
    remR.push(a);
    remC.push(b);
  }
  const lv = new Array<number>(tanks.length).fill(0);
  const sols: string[] = [];
  const rec = (k: number): void => {
    if (sols.length >= limit) return;
    if (k === order.length) {
      for (let y = 0; y < h; y++) if (d.rk[y]! >= 0 && rs[y] !== d.rk[y]) return;
      for (let x = 0; x < w; x++) if (d.ck[x]! >= 0 && cs[x] !== d.ck[x]) return;
      const g = new Array<string>(w * h).fill('.');
      tanks.forEach((t, r) => waterAt(t, lv[r]!).forEach((i) => (g[i] = '#')));
      sols.push(g.join(''));
      return;
    }
    const r = order[k]!;
    for (const L of cand[r]!) {
      const wet = waterAt(tanks[r]!, L);
      for (const i of wet) {
        rs[Math.floor(i / w)]!++;
        cs[i % w]!++;
      }
      let good = true;
      for (let y = 0; y < h && good; y++) if (d.rk[y]! >= 0 && (rs[y]! > d.rk[y]! || rs[y]! + remR[k + 1]![y]! < d.rk[y]!)) good = false;
      for (let x = 0; x < w && good; x++) if (d.ck[x]! >= 0 && (cs[x]! > d.ck[x]! || cs[x]! + remC[k + 1]![x]! < d.ck[x]!)) good = false;
      if (good) {
        lv[r] = L;
        rec(k + 1);
      }
      for (const i of wet) {
        rs[Math.floor(i / w)]!--;
        cs[i % w]!--;
      }
    }
  };
  rec(0);
  return sols;
}
/** 正解を ルールどおりに 検算（B 流） */
function checkSolB(d: LevelDef): string | null {
  const { w, h, sol } = d;
  for (const t of tanksB(d)) {
    let wetAbove = false;
    for (let j = 0; j < t.rows.length; j++) {
      const st = t.at[j]!.map((i) => sol[i] === '#');
      if (st.some((x) => x !== st[0])) return '同じ 行の マスが そろっていない';
      if (wetAbove && !st[0]) return 'みずの したに くうき';
      if (st[0]) wetAbove = true;
    }
  }
  for (let y = 0; y < h; y++) if (d.rk[y]! >= 0 && d.rk[y] !== [...Array(w).keys()].filter((x) => sol[y * w + x] === '#').length) return `行 ${y} の かず`;
  for (let x = 0; x < w; x++) if (d.ck[x]! >= 0 && d.ck[x] !== [...Array(h).keys()].filter((y) => sol[y * w + x] === '#').length) return `列 ${x} の かず`;
  for (let i = 0; i < w * h; i++) {
    if (d.rm[i]! < 0 && sol[i] === '#') return 'いわに みず';
    if (d.giv[i] === 'w' && sol[i] !== '#') return 'はじめの みずが ちがう';
    if (d.giv[i] === 'a' && sol[i] === '#') return 'はじめの くうきが ちがう';
  }
  return null;
}
/** おふろが つながって いるか（B 独自） */
function connectedB(d: LevelDef): boolean {
  const n = Math.max(-1, ...d.rm) + 1;
  for (let r = 0; r < n; r++) {
    const cs = d.rm.map((x, i) => (x === r ? i : -1)).filter((i) => i >= 0);
    const seen = new Set<number>([cs[0]!]);
    const st = [cs[0]!];
    while (st.length) {
      const c = st.pop()!;
      const x = c % d.w;
      for (const y of [c - d.w, c + d.w, x > 0 ? c - 1 : -1, x < d.w - 1 ? c + 1 : -1]) if (y >= 0 && y < d.w * d.h && d.rm[y] === r && !seen.has(y)) (seen.add(y), st.push(y));
    }
    if (seen.size !== cs.length) return false;
  }
  return true;
}
/** B の でたらめ成功率: Π（はじめの しるしと あう 水位の かず）を BigInt で 正確に 数えて 常用対数 */
function oddsB(d: LevelDef): number {
  let num = 1n;
  for (const t of tanksB(d)) num *= BigInt(Math.max(1, levelsOk(d, t).length));
  const s = num.toString();
  const lead = Number(s.slice(0, 15)) / 10 ** Math.min(14, s.length - 1);
  return s.length - 1 + Math.log10(lead);
}

// ====== 面の 検査 ======
const tbl: string[][] = [];
ok(worlds.length === 8, `ワールド数 ${worlds.length}`);
let total = 0;
const worldOdds: number[][] = [];
const worldHard: number[] = [];
const hardRows: string[] = [];
let hintMax = 0;
let fallback = 0;
let mistakeRuns = 0;
let partialRuns = 0;
let falseAlarm = 0;
let falseTrials = 0;
let gravDetected = 0;
let gravTrials = 0;
let overDetected = 0;
let overTrials = 0;
let longText = 0;
let newUse = 0;
let newUseTotal = 0;
let detFail = 0;
const rnd = mulberry32(777);
const RISE = 1.9; // 前の 面より これを こえて 難しくなる 上がり幅は 許さない
const FALL = 0.45; // 前の 面の これより 下がる 逆転も 許さない

worlds.forEach((wd, wi) => {
  const pl = PLAN[wi]!;
  ok(wd.levels.length === 5, `W${wi + 1} の 面数 ${wd.levels.length}`);
  const odds: number[] = [];
  wd.levels.forEach((l, li) => {
    total++;
    const id = `${wi + 1}-${li + 1}`;
    ok(l.id === id, `id ${l.id} != ${id}`);
    const { w, h } = l;
    const N = w * h;
    ok(w === pl.sizes[li]![0] && h === pl.sizes[li]![1], `${id} 盤 ${w}×${h}`);
    ok(Math.max(w, h) <= 10, `${id} 盤が 大きすぎる`);
    ok(l.sol.length === N && l.rm.length === N && l.giv.length === N && l.rk.length === h && l.ck.length === w, `${id} 長さ`);
    ok(connectedB(l), `${id} おふろが つながって いない`);
    const rocks = l.rm.filter((x) => x < 0).length;
    ok(wi < 7 ? rocks === 0 : rocks >= 3, `${id} いわの 数 ${rocks}`);
    if (wi === 7 && li === 0) ok(rocks >= 4, `${id} いわが 少ない`);
    const nGiv = l.giv.split('').filter((c) => c !== '.').length;
    const nHid = l.rk.concat(l.ck).filter((x) => x < 0).length;
    if (wi < 3) ok(nGiv === 0, `${id} W4 前なのに はじめの しるし`);
    if (wi < 4) ok(nHid === 0, `${id} W5 前なのに ？`);
    if (wi === 3 && li === 0) ok(nGiv >= 2, `${id} はじめの しるしが 少ない`);
    if (wi === 4) ok(nHid === 1, `${id} W5 は ？が ちょうど 1 つ（${nHid}）`);
    const bad = checkSolB(l);
    ok(bad === null, `${id} 正解が ルール違反: ${bad}`);
    const p = puzOf(l);
    const a = solveAll(p, 2);
    const b = solveB(l);
    ok(a.length === 1, `${id} A の 解の数 ${a.length}`);
    ok(b.length === 1, `${id} B の 解の数 ${b.length}`);
    ok(a[0] === l.sol && b[0] === l.sol, `${id} 解が 一致しない`);
    const oa = randomLog10(p);
    const ob = oddsB(l);
    ok(Math.abs(oa - ob) < 1e-6, `${id} でたらめ成功率 A=${oa} B=${ob}`);
    odds.push(oa);
    // 手筋: そのワールドで 使える 手筋だけで 解ける・必須性
    const allow = levelAllow(wi, li);
    const hs = humanSolve(p, allow);
    ok(hs.solved, `${id} 手筋だけで 解けない`);
    ok(JSON.stringify(Object.keys(hs.used).map(Number).sort((x, y) => x - y)) === JSON.stringify(l.use), `${id} use が 保存と ちがう`);
    const need = pl.need[li];
    if (need !== undefined) {
      ok((hs.used[need] ?? 0) >= 1, `${id} で ${RULE_BY_ID[need]!.name} を 使わない`);
      ok(!humanSolve(p, allow, new Set([need])).solved, `${id} は ${RULE_BY_ID[need]!.name} なしでも 解ける`);
    }
    for (const r of l.use) ok(((allow >> r) & 1) === 1, `${id} まだ 出ない 手筋 ${RULE_BY_ID[r]!.name} を 使う`);
    const nw = pl.need[0];
    if (li > 0 && nw !== undefined) {
      newUseTotal++;
      if (l.use.includes(nw)) newUse++;
    }
    // ヒント: 最初から 手筋だけで 最後まで（2 回 走らせて 同じ 進行）
    const seqs: string[] = [];
    for (let rep = 0; rep < 2; rep++) {
      const val = Int8Array.from({ length: N }, (_, i) => (p.sOf[i]! >= 0 ? p.lock[p.sOf[i]!]! : 0));
      let hints = 0;
      const seq: string[] = [];
      for (; hints < 400 && !isSolved(p, val); hints++) {
        const hh = hintFor(p, val, l.sol, allow);
        if (hh.kind !== 'move') {
          fails.push(`${id} ヒント ${hh.kind}`);
          break;
        }
        if (hh.rule < 0) fallback++;
        if (hh.text.length + hh.name.length > 100) longText++;
        ok(hh.water.every((c) => l.sol[c] === '#' && val[c] !== 2) && hh.air.every((c) => l.sol[c] !== '#' && val[c] !== 1), `${id} ヒントが 正解と ちがう`);
        seq.push(`${hh.rule}:${hh.water.join(',')}|${hh.air.join(',')}`);
        for (const c of hh.water) val[c] = 2;
        for (const c of hh.air) val[c] = 1;
      }
      ok(isSolved(p, val), `${id} ヒントで 完走できない`);
      hintMax = Math.max(hintMax, hints);
      seqs.push(seq.join(';'));
    }
    if (seqs[0] !== seqs[1]) detFail++;
    // ヒント: 途中の 正しい 状態 / まちがいの あと から
    for (let r = 0; r < 8; r++) {
      const val = Int8Array.from({ length: N }, (_, i) => (p.sOf[i]! >= 0 ? p.lock[p.sOf[i]!]! : 0));
      const partial = r % 2 === 0;
      for (let s = 0; s < p.nS; s++) if (rnd() < 0.3) for (const c of p.sl[s]!.cells) val[c] = l.sol[c] === '#' ? 2 : 1;
      if (!partial) {
        for (let m = 0; m < 1 + Math.floor(rnd() * 3); m++) {
          const s = Math.floor(rnd() * p.nS);
          if (p.lock[s]) continue;
          for (const c of p.sl[s]!.cells) val[c] = l.sol[c] === '#' ? 1 : 2;
        }
        mistakeRuns++;
      } else partialRuns++;
      let guard = 0;
      for (; guard < 400 && !isSolved(p, val); guard++) {
        const hh = hintFor(p, val, l.sol, allow);
        if (hh.kind === 'done') break;
        if (hh.kind === 'mistake') {
          for (const c of hh.cells) val[c] = 0;
          continue;
        }
        if (hh.rule < 0) fallback++;
        for (const c of hh.water) val[c] = 2;
        for (const c of hh.air) val[c] = 1;
      }
      ok(isSolved(p, val), `${id} 途中 / まちがいの あとから 完走できない`);
      if (partial) {
        // 正しい 途中の 状態なのに まちがいと 言わない
        const val2 = Int8Array.from({ length: N }, (_, i) => (p.sOf[i]! >= 0 ? p.lock[p.sOf[i]!]! : 0));
        for (let s = 0; s < p.nS; s++) if (rnd() < 0.4) for (const c of p.sl[s]!.cells) val2[c] = l.sol[c] === '#' ? 2 : 1;
        ok(hintFor(p, val2, l.sol, allow).kind !== 'mistake', `${id} 正しい 途中なのに まちがい と 言った`);
      }
    }
    // まちがい検出: 正解に 向かう 途中の 状態では 赤が 出ない
    for (let r = 0; r < 25; r++) {
      const val = new Int8Array(N);
      for (let s = 0; s < p.nS; s++) {
        const x = rnd();
        if (x < 0.6) for (const c of p.sl[s]!.cells) val[c] = l.sol[c] === '#' ? 2 : 1;
      }
      falseTrials++;
      const e = errorsOf(p, val);
      if (e.cells.size || e.lines.size) falseAlarm++;
    }
    // みずの したに くうきは 赤に なる
    for (let r = 0; r < p.nReg; r++) {
      const ss = p.regSl[r]!;
      if (ss.length < 2) continue;
      const val = new Int8Array(N);
      for (const c of p.sl[ss[0]!]!.cells) val[c] = 2;
      for (const c of p.sl[ss[ss.length - 1]!]!.cells) val[c] = 1;
      gravTrials++;
      const e = errorsOf(p, val);
      if (p.sl[ss[0]!]!.cells.every((c) => e.cells.has(c)) && p.sl[ss[ss.length - 1]!]!.cells.every((c) => e.cells.has(c))) gravDetected++;
      break;
    }
    // かずより 多い みずは 赤に なる
    for (let li2 = 0; li2 < p.lines.length; li2++) {
      const line = p.lines[li2]!;
      if (line.clue < 0 || line.ents.reduce((a, e) => a + e.wt, 0) <= line.clue) continue;
      const val = new Int8Array(N);
      let c = 0;
      for (const e of line.ents) {
        if (c > line.clue) break;
        for (const x of p.sl[e.s]!.cells) val[x] = 2;
        c += e.wt;
      }
      overTrials++;
      if (errorsOf(p, val).lines.has(li2)) overDetected++;
      break;
    }
  });
  for (let k = 1; k < odds.length; k++) ok(odds[k]! >= odds[k - 1]! - 0.9, `W${wi + 1}-${k + 1} でたらめ成功率が 前の 面より 下がった（${odds[k - 1]!.toFixed(2)} → ${odds[k]!.toFixed(2)}）`);
  worldOdds.push(odds);
  const hs = wd.levels.map((l) => hardOf(l));
  hs.forEach((x, k) => {
    if (k === 0) return;
    ok(x <= hs[k - 1]! * RISE + 1, `${wd.levels[k]!.id} 難しさの 上がり幅が 急（${hs[k - 1]!.toFixed(1)} → ${x.toFixed(1)}）`);
    ok(x >= hs[k - 1]! * FALL - 0.5, `${wd.levels[k]!.id} 難しさが 前の 面より 大きく 下がった（${hs[k - 1]!.toFixed(1)} → ${x.toFixed(1)}）`);
  });
  worldHard.push(hs.reduce((x, y) => x + y, 0) / hs.length);
  hardRows.push(`W${wi + 1}: ${hs.map((x) => x.toFixed(1)).join(' ')}`);
  tbl.push([`W${wi + 1} ${WORLD_TEXT[wi]!.name}`, wd.levels.map((l) => `${l.w}×${l.h}`).join(','), wd.levels.map((l) => Math.max(...l.rm) + 1).join(','), wd.levels.map((l) => l.use.length).join(',')]);
});

const meanLog = worldOdds.map((o) => o.reduce((x, y) => x + y, 0) / o.length);
for (let i = 1; i < meanLog.length; i++) ok(meanLog[i]! > meanLog[i - 1]!, `でたらめ成功率が W${i} → W${i + 1} で 下がらない（${meanLog[i - 1]!.toFixed(2)} → ${meanLog[i]!.toFixed(2)}）`);
for (let i = 1; i < worldHard.length; i++) ok(worldHard[i]! > worldHard[i - 1]!, `難しさ（手筋の 重みの 合計）が W${i} → W${i + 1} で 上がらない（${worldHard[i - 1]!.toFixed(1)} → ${worldHard[i]!.toFixed(1)}）`);
ok(falseAlarm === 0, `正しい 途中の 状態で 赤が 出た ${falseAlarm} 回`);
ok(gravDetected === gravTrials, `みずの したの くうきを 赤に できない ${gravTrials - gravDetected}`);
ok(overDetected === overTrials, `かずより 多い みずを 赤に できない ${overTrials - overDetected}`);
ok(fallback === 0, `手筋で 進めず 正解から 教えた ヒント ${fallback} 回`);
ok(longText === 0, `ヒントの 文が 長すぎる ${longText} 回`);
ok(detFail === 0, `ヒントの 進行が 実行ごとに ちがう ${detFail} 面`);
ok(total === 40, `面の 数 ${total}`);
ok(newUse >= Math.ceil(newUseTotal * 0.6), `2〜5 面目で ワールドの 新手筋を 使う 面が 少ない（${newUse}/${newUseTotal}）`);

console.log('ワールド | 盤 | おふろの 数 | 使った 手筋の 数');
for (const r of tbl) console.log(r.join(' | '));
console.log('難しさ（重みつきの 手筋の 回数）:');
for (const r of hardRows) console.log('  ' + r);
console.log('難しさ W 平均:', worldHard.map((x) => x.toFixed(1)).join(' → '));
console.log('でたらめ成功率（1 / 10^x の x, 5 面の 平均）:', meanLog.map((x) => x.toFixed(2)).join(' → '));
console.log(`2〜5 面目で その ワールドの 新手筋を 使う 面: ${newUse}/${newUseTotal}`);
console.log(`ヒント完走 最大 ${hintMax} 回 / 途中 ${partialRuns} 回・まちがいの あと ${mistakeRuns} 回 / 手筋で 進めず ${fallback} / 偽の 赤 ${falseAlarm}/${falseTrials} / 重力違反 検出 ${gravDetected}/${gravTrials} / 数ごえ 検出 ${overDetected}/${overTrials} / 進行の ゆらぎ ${detFail}`);
if (fails.length) {
  console.log(`\n失敗 ${fails.length} 件`);
  for (const f of fails.slice(0, 40)) console.log(' ×', f);
  process.exit(1);
}
console.log('\nすべて OK');
