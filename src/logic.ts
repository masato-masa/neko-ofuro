// ねこのおふろ（おふろごとに みずの たかさを きめる パズル）の 論理。実装 A: 手筋ごとの 推論 + 深さ優先。
// 実装 B（おふろの たかさを 順に きめる 全探索）は scripts/audit.ts にある。2 つが 解の数・解・でたらめ成功率で 一致することを 毎回 確かめる。
//
// 盤 w×h は「おふろ」（つながった マスの かたまり）に 区切られて いる。W8 は 「いわ」（どの おふろでも ない マス）も ある。
//   ルール 1: おふろの みずは 1 つの たかさ。おなじ おふろで おなじ 行の マスは ぜんぶ おなじ（みず か くうき）
//   ルール 2: みずは したから たまる。みずの マスの した（おなじ おふろ）は ぜんぶ みず
//   ルール 3: 行・列の ふちの かずは、その 行・列の みずの マスの かず（？は かくれた かず）
//   ルール 4（W4〜）: はじめから みず / くうきに きまって いる マスが ある
// 内部では 「スライス」（おふろ × 行 = おなじ 状態に なる マスの 組）を 単位に する。状態: sv[s] = 0（まだ）/ 1（くうき）/ 2（みず）。

export interface LevelDef {
  id: string; // '1-1'
  w: number;
  h: number;
  rm: number[]; // マスごとの おふろの 番号。-1 = いわ
  rk: number[]; // 行の かず（-1 = ？）
  ck: number[]; // 列の かず（-1 = ？）
  giv: string; // w*h 文字。'.' なし / 'w' はじめから みず / 'a' はじめから くうき
  sol: string; // w*h 文字。'#' みず / '.' それ以外
  use: number[]; // 解くのに つかった 手筋
}

export const R = { GRAV: 0, COUNT: 1, FIT: 2, LEVEL: 3, TOTAL: 4, TRY: 5, CASE: 6 } as const;
export interface RuleMeta {
  id: number;
  name: string;
  text: string;
  world: number; // 登場する ワールド（0 始まり）
  w: number; // 難しさの 重み
}
export const RULES: RuleMeta[] = [
  { id: R.GRAV, name: 'みずは したへ', text: 'みずの した は みず、くうきの うえ は くうき', world: 0, w: 0.3 },
  { id: R.COUNT, name: 'かずを そろえる', text: 'かずが そろったら のこりは くうき。のこりが かずと おなじなら ぜんぶ みず', world: 0, w: 0.4 },
  { id: R.FIT, name: 'ぴったり はめる', text: 'ここを みずに（くうきに）すると かずに ぴったり ならない', world: 1, w: 1.3 },
  { id: R.LEVEL, name: 'たかさを しらべる', text: 'おふろの たかさを かえると その 行・列の かずに ならない たかさは ない', world: 2, w: 2.2 },
  { id: R.TOTAL, name: 'ぜんぶの ごうけい', text: '行の かずの ごうけい ＝ 列の かずの ごうけい。？の かずが わかる', world: 4, w: 2.4 },
  { id: R.TRY, name: 'ためしてみる', text: 'ここを みずに（くうきに）すると 進めて 矛盾する → はんたいが 正しい', world: 5, w: 1.6 },
  { id: R.CASE, name: 'たかさ ばあいわけ', text: 'おふろの たかさを 1 つずつ 進めて、どの たかさでも 同じに きまる マスは そう きまる', world: 6, w: 3 },
];
export const RULE_BY_ID: Record<number, RuleMeta> = Object.fromEntries(RULES.map((r) => [r.id, r]));
const ORDER: number[] = [R.GRAV, R.COUNT, R.FIT, R.LEVEL, R.TOTAL, R.CASE, R.TRY];
/** ワールド wi（0 始まり）で 使える 手筋。TRY（ためしてみる）は tryOk の ときだけ。 */
export function allowOf(wi: number, tryOk = false): number {
  let m = 0;
  for (const r of RULES) if (r.world <= wi && (r.id !== R.TRY || tryOk)) m |= 1 << r.id;
  return m;
}
/** 面（ワールド wi・面 li、どちらも 0 始まり）で 使える 手筋。ためしてみるは W6 の ぜんぶと W8 の 2 面目から。 */
export const levelAllow = (wi: number, li: number): number => allowOf(wi, wi === 5 || (wi === 7 && li >= 1));
/** 解くのに 使える ぜんぶ（ためす・ばあいわけ は のぞく） */
export const BASE_RULES = RULES.reduce((m, r) => (r.id === R.TRY || r.id === R.CASE ? m : m | (1 << r.id)), 0);
const on = (allow: number, r: number): boolean => ((allow >> r) & 1) === 1;

export interface WorldText {
  name: string;
  teach: string;
}
export const WORLD_TEXT: WorldText[] = [
  { name: 'みずは したから', teach: 'おふろの みずは したから たまる。ふちの かずは その 行・列の みずの マスの かず' },
  { name: 'ぴったり はめる', teach: 'ふちの かずに ぴったりに なる ならべかたを 考える。ここを みずに すると 多すぎる、は くうき' },
  { name: 'みずの たかさ', teach: 'おふろの たかさを 1 つに きめる。列の かずに ぴったりに ならない たかさは ない' },
  { name: 'はじめから あるよ', teach: '新しい しるし。はじめから みず（青）と くうき（あわ）に きまって いる マスが ある' },
  { name: 'かくれた かず', teach: '新しい しるし。？の かずは、行の かずの ごうけい ＝ 列の かずの ごうけい から わかる' },
  { name: 'ためして みる', teach: 'ここを みずと 考えて 進めて 矛盾したら、そこは くうき' },
  { name: 'たかさ ばあいわけ', teach: 'おふろの たかさを 1 つずつ 考えて、どれでも 同じに きまる マスを さがす' },
  { name: 'いわの おふろ', teach: '新しい しるし。いわは どの おふろでも ない。かずにも 入らない' },
];
export const WORLD_NAMES = WORLD_TEXT.map((w) => w.name);

// ---------------------------------------------------------------- 盤の 下ごしらえ
export interface Slice {
  reg: number;
  y: number;
  j: number; // おふろの 中の 位置（うえから 0）
  cells: number[];
}
export interface Ent {
  s: number;
  wt: number;
}
export interface Line {
  row: boolean;
  at: number;
  clue: number;
  ents: Ent[];
  cells: number[];
}
export interface Puz {
  w: number;
  h: number;
  N: number;
  nReg: number;
  nS: number;
  rm: Int16Array;
  sl: Slice[];
  sOf: Int16Array; // マス → スライス（いわ = -1）
  regSl: number[][]; // おふろごとの スライス（うえから）
  lines: Line[]; // 行（0..h-1）→ 列（h..h+w-1）
  lock: Int8Array; // スライスごと はじめの 状態
  rocks: number;
}
export function puzOf(def: LevelDef): Puz {
  const { w, h } = def;
  const N = w * h;
  const nReg = Math.max(-1, ...def.rm) + 1;
  const sl: Slice[] = [];
  const sOf = new Int16Array(N).fill(-1);
  const regSl: number[][] = Array.from({ length: nReg }, () => []);
  let rocks = 0;
  for (let y = 0; y < h; y++) {
    const seen = new Map<number, number>();
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const r = def.rm[i]!;
      if (r < 0) {
        rocks++;
        continue;
      }
      let s = seen.get(r);
      if (s === undefined) {
        s = sl.length;
        seen.set(r, s);
        sl.push({ reg: r, y, j: regSl[r]!.length, cells: [] });
        regSl[r]!.push(s);
      }
      sl[s]!.cells.push(i);
      sOf[i] = s;
    }
  }
  const lines: Line[] = [];
  for (let y = 0; y < h; y++) {
    const ents: Ent[] = [];
    const cells: number[] = [];
    for (let x = 0; x < w; x++) if (def.rm[y * w + x]! >= 0) cells.push(y * w + x);
    const ss = new Set(cells.map((i) => sOf[i]!));
    for (const s of ss) ents.push({ s, wt: sl[s]!.cells.length });
    lines.push({ row: true, at: y, clue: def.rk[y]!, ents, cells: Array.from({ length: w }, (_, x) => y * w + x) });
  }
  for (let x = 0; x < w; x++) {
    const ents: Ent[] = [];
    for (let y = 0; y < h; y++) if (def.rm[y * w + x]! >= 0) ents.push({ s: sOf[y * w + x]!, wt: 1 });
    lines.push({ row: false, at: x, clue: def.ck[x]!, ents, cells: Array.from({ length: h }, (_, y) => y * w + x) });
  }
  const lock = new Int8Array(sl.length);
  for (let i = 0; i < N; i++) {
    const c = def.giv[i];
    if (c === 'w' || c === 'a') lock[sOf[i]!] = c === 'w' ? 2 : 1;
  }
  return { w, h, N, nReg, nS: sl.length, rm: Int16Array.from(def.rm), sl, sOf, regSl, lines, lock, rocks };
}
export const initSv = (p: Puz): Int8Array => Int8Array.from(p.lock);
/** マスの 状態（0 / 1 / 2）→ スライスの 状態。スライスの マスが ぜんぶ おなじでなければ まだ。 */
export function svOf(p: Puz, val: ArrayLike<number>): Int8Array {
  const sv = new Int8Array(p.nS);
  for (let s = 0; s < p.nS; s++) {
    const c = p.sl[s]!.cells;
    const v0 = val[c[0]!]!;
    sv[s] = c.every((i) => val[i] === v0) ? v0 : 0;
    if (p.lock[s]) sv[s] = p.lock[s]!;
  }
  return sv;
}
export function cellsOf(p: Puz, sv: ArrayLike<number>): Int8Array {
  const v = new Int8Array(p.N);
  for (let s = 0; s < p.nS; s++) for (const i of p.sl[s]!.cells) v[i] = sv[s]!;
  return v;
}
export const initVal = (p: Puz): Int8Array => cellsOf(p, initSv(p));

// ---------------------------------------------------------------- 小さな 道具
/** おふろ r の 水位の はんい [lo, hi]（水位 L = 下から L 行が みず）と その もと */
function bounds(p: Puz, sv: ArrayLike<number>, r: number): { lo: number; hi: number; wj: number; aj: number } {
  const ss = p.regSl[r]!;
  const n = ss.length;
  let lo = 0;
  let hi = n;
  let wj = -1;
  let aj = -1;
  for (let j = 0; j < n; j++) {
    const v = sv[ss[j]!];
    if (v === 2 && n - j > lo) {
      lo = n - j;
      wj = j;
    } else if (v === 1 && n - 1 - j < hi) {
      hi = n - 1 - j;
      aj = j;
    }
  }
  return { lo, hi, wj, aj };
}
const contribOf = (p: Puz, r: number, ents: Ent[], L: number): number => {
  const ss = p.regSl[r]!;
  const n = ss.length;
  let c = 0;
  for (const e of ents) if (n - p.sl[e.s]!.j <= L) c += e.wt;
  return c;
};
interface LineStat {
  w: number;
  u: number;
  us: Ent[];
}
function lineStat(line: Line, sv: ArrayLike<number>): LineStat {
  let w = 0;
  let u = 0;
  const us: Ent[] = [];
  for (const e of line.ents) {
    const v = sv[e.s];
    if (v === 2) w += e.wt;
    else if (v === 0) {
      u += e.wt;
      us.push(e);
    }
  }
  return { w, u, us };
}
/** 部分集合の 和の 集合（ビット）。重みは 小さい（行・列の 長さ 以下） */
const reach = (ws: number[]): number => {
  let m = 1;
  for (const x of ws) m |= m << x;
  return m;
};
const lineCells = (p: Puz, line: Line): number[] => line.cells.filter((i) => p.rm[i]! >= 0);

/** ルール違反が はっきり している か（手筋ではなく ルールの 検査） */
function contra(p: Puz, sv: ArrayLike<number>): boolean {
  for (let r = 0; r < p.nReg; r++) {
    const b = bounds(p, sv, r);
    if (b.lo > b.hi) return true;
  }
  for (const line of p.lines) {
    if (line.clue < 0) continue;
    const { w, u } = lineStat(line, sv);
    if (w > line.clue || w + u < line.clue) return true;
  }
  return false;
}

// ---------------------------------------------------------------- 手筋
export interface Inf {
  s: number;
  v: 1 | 2;
  text?: string;
}
export interface Step {
  rule: number;
  infs: Inf[];
  why: number[]; // 見る マス（だいだいの わ）
  lines: number[]; // 見る 行・列（ふちの かずを 光らせる）
}
export const CONTRA = 'contra' as const;
export type Found = Step | null | typeof CONTRA;

type Out = Inf[];
const T_COUNT_DONE = 'かずが そろった → のこりは くうき';
const T_COUNT_FULL = 'のこりの マスが ぜんぶ みず';

function countLine(p: Puz, sv: ArrayLike<number>, line: Line, clue: number, out: Out, pre = ''): void {
  const { w, u, us } = lineStat(line, sv);
  if (!us.length) return;
  if (w === clue) for (const e of us) out.push({ s: e.s, v: 1, text: pre + T_COUNT_DONE });
  else if (w + u === clue) for (const e of us) out.push({ s: e.s, v: 2, text: pre + T_COUNT_FULL });
}
function fitLine(p: Puz, sv: ArrayLike<number>, line: Line, clue: number, out: Out, pre = ''): void {
  const { w, us } = lineStat(line, sv);
  const need = clue - w;
  if (need < 0 || !us.length) return;
  us.forEach((e, k) => {
    const others = reach(us.filter((_, q) => q !== k).map((x) => x.wt));
    const okAir = ((others >> need) & 1) === 1;
    const okWater = need - e.wt >= 0 && ((others >> (need - e.wt)) & 1) === 1;
    if (okAir && !okWater) out.push({ s: e.s, v: 1, text: pre + 'ここを みずに すると かずを こえる（ぴったりに ならない）→ くうき' });
    else if (!okAir && okWater) out.push({ s: e.s, v: 2, text: pre + 'ここを くうきに すると かずに たりない（ぴったりに ならない）→ みず' });
  });
}
function levelLine(p: Puz, sv: ArrayLike<number>, line: Line, clue: number, out: Out, pre = ''): void {
  const byReg = new Map<number, Ent[]>();
  for (const e of line.ents) {
    const r = p.sl[e.s]!.reg;
    if (!byReg.has(r)) byReg.set(r, []);
    byReg.get(r)!.push(e);
  }
  const regs = [...byReg.keys()];
  const doms = regs.map((r) => {
    const b = bounds(p, sv, r);
    const ms: number[] = [];
    for (let L = b.lo; L <= b.hi; L++) ms.push(contribOf(p, r, byReg.get(r)!, L));
    return { r, b, ms };
  });
  const conv = (a: number, b: number): number => {
    let m = 0;
    for (let i = 0; i < 31; i++) if ((a >> i) & 1) m |= b << i;
    return m;
  };
  const maskOf = (ms: number[]): number => ms.reduce((m, x) => m | (1 << x), 0);
  doms.forEach((d, k) => {
    let rest = 1;
    doms.forEach((d2, q) => {
      if (q !== k) rest = conv(rest, maskOf(d2.ms));
    });
    let nlo = -1;
    let nhi = -1;
    for (let L = d.b.lo; L <= d.b.hi; L++) {
      const c = clue - d.ms[L - d.b.lo]!;
      if (c >= 0 && ((rest >> c) & 1) === 1) {
        if (nlo < 0) nlo = L;
        nhi = L;
      }
    }
    if (nlo < 0) return;
    const ss = p.regSl[d.r]!;
    const n = ss.length;
    for (let j = 0; j < n; j++) {
      const s = ss[j]!;
      if (sv[s] !== 0) continue;
      if (n - j <= nlo) out.push({ s, v: 2, text: pre + 'この おふろの みずの たかさは ここまで ある（それ より 低いと かずに ならない）' });
      else if (n - j > nhi) out.push({ s, v: 1, text: pre + 'この おふろの みずの たかさは ここまで（それ より 高いと かずに ならない）' });
    }
  });
}
const lineFeasible = (p: Puz, sv: ArrayLike<number>, line: Line, clue: number): boolean => {
  const { w, u } = lineStat(line, sv);
  return w <= clue && w + u >= clue;
};
/** 行・列の 数が ひとつ かくれて いる とき、ぜんぶの ごうけいから わかる 値 */
function totalClue(p: Puz): { idx: number; val: number } | null {
  let hid = -1;
  let cnt = 0;
  let sr = 0;
  let sc = 0;
  p.lines.forEach((l, i) => {
    if (l.clue < 0) {
      hid = i;
      cnt++;
    } else if (l.row) sr += l.clue;
    else sc += l.clue;
  });
  if (cnt !== 1) return null;
  const v = p.lines[hid]!.row ? sc - sr : sr - sc;
  return v >= 0 ? { idx: hid, val: v } : null;
}

type Collect = (p: Puz, sv: Int8Array, allow: number, out: Out, why: { cells: number[]; lines: number[] }) => void;
const LINE_RULES: Record<number, (p: Puz, sv: ArrayLike<number>, line: Line, clue: number, out: Out, pre?: string) => void> = {
  [R.COUNT]: countLine,
  [R.FIT]: fitLine,
  [R.LEVEL]: levelLine,
};
const COLLECT: Record<number, Collect> = {
  [R.GRAV]: (p, sv, _a, out, why) => {
    for (let r = 0; r < p.nReg; r++) {
      const ss = p.regSl[r]!;
      const n = ss.length;
      const b = bounds(p, sv, r);
      for (let j = 0; j < n; j++) {
        const s = ss[j]!;
        if (sv[s] !== 0) continue;
        if (n - j <= b.lo && b.wj >= 0) {
          out.push({ s, v: 2, text: 'みずの した は みず' });
          why.cells.push(...p.sl[ss[b.wj]!]!.cells);
        } else if (n - j > b.hi && b.aj >= 0) {
          out.push({ s, v: 1, text: 'くうきの うえ は くうき' });
          why.cells.push(...p.sl[ss[b.aj]!]!.cells);
        }
      }
    }
  },
  [R.COUNT]: (p, sv, _a, out, why) => perLine(p, sv, COUNT_ONLY, out, why),
  [R.FIT]: (p, sv, _a, out, why) => perLine(p, sv, FIT_ONLY, out, why),
  [R.LEVEL]: (p, sv, _a, out, why) => perLine(p, sv, LEVEL_ONLY, out, why),
  [R.TOTAL]: (p, sv, allow, out, why) => {
    const t = totalClue(p);
    if (!t) return;
    const line = p.lines[t.idx]!;
    const pre = `？は ${t.val}（ぜんぶの ごうけい）。`;
    const tmp: Out = [];
    for (const rule of [R.COUNT, R.FIT, R.LEVEL]) {
      if (!on(allow, rule)) continue;
      LINE_RULES[rule]!(p, sv, line, t.val, tmp, pre);
      if (tmp.length) break;
    }
    if (tmp.length) {
      out.push(...tmp);
      why.lines.push(t.idx);
      why.cells.push(...lineCells(p, line));
    }
  },
};
const COUNT_ONLY = [R.COUNT];
const FIT_ONLY = [R.FIT];
const LEVEL_ONLY = [R.LEVEL];
/** 行・列ごとに 手筋を あてて、見つけた 最初の 1 本（の 全部）を 返す */
function perLine(p: Puz, sv: Int8Array, rules: number[], out: Out, why: { cells: number[]; lines: number[] }): void {
  for (let li = 0; li < p.lines.length; li++) {
    const line = p.lines[li]!;
    if (line.clue < 0) continue;
    const tmp: Out = [];
    for (const rule of rules) LINE_RULES[rule]!(p, sv, line, line.clue, tmp);
    if (tmp.length) {
      out.push(...tmp);
      why.lines.push(li);
      why.cells.push(...lineCells(p, line));
      return;
    }
  }
}

/** 手筋 1 つぶんを 見つける。矛盾を 見つけたら CONTRA。 */
export function findStep(p: Puz, sv: Int8Array, allow: number): Found {
  for (const rule of ORDER) {
    if (!on(allow, rule)) continue;
    if (rule === R.TRY) {
      const f = tryStep(p, sv, allow & ~(1 << R.TRY) & ~(1 << R.CASE));
      if (f) return f;
      continue;
    }
    if (rule === R.CASE) {
      const f = caseStep(p, sv, allow & ~(1 << R.TRY) & ~(1 << R.CASE));
      if (f) return f;
      continue;
    }
    const raw: Out = [];
    const why = { cells: [] as number[], lines: [] as number[] };
    COLLECT[rule]!(p, sv, allow, raw, why);
    if (!raw.length) continue;
    const seen = new Map<number, Inf>();
    const infs: Inf[] = [];
    for (const f of raw) {
      const cur = sv[f.s]!;
      if (cur !== 0) {
        if (cur !== f.v) return CONTRA;
        continue;
      }
      const prev = seen.get(f.s);
      if (prev) {
        if (prev.v !== f.v) return CONTRA;
        continue;
      }
      seen.set(f.s, f);
      infs.push(f);
    }
    if (infs.length) return { rule, infs, why: [...new Set(why.cells)], lines: [...new Set(why.lines)] };
  }
  return null;
}
const unkSlices = (p: Puz, sv: ArrayLike<number>): number[] => {
  const o: number[] = [];
  for (let s = 0; s < p.nS; s++) if (sv[s] === 0) o.push(s);
  return o;
};
function tryStep(p: Puz, sv: Int8Array, allow: number): Found {
  for (const s of unkSlices(p, sv)) {
    for (const v of [2, 1] as const) {
      const t = sv.slice();
      t[s] = v;
      if (propagate(p, t, allow).contra) {
        const o: 1 | 2 = v === 2 ? 1 : 2;
        return { rule: R.TRY, infs: [{ s, v: o, text: `ここを ${v === 2 ? 'みずに' : 'くうきに'} すると 進めて 矛盾する → ${o === 1 ? 'くうき' : 'みず'}` }], why: p.sl[s]!.cells.slice(), lines: [] };
      }
    }
  }
  return null;
}
/** たかさ ばあいわけ: たかさの 候補が 2〜4 の おふろを、たかさごとに 進めて どれでも 同じに きまる スライスを 探す */
function caseStep(p: Puz, sv: Int8Array, allow: number): Found {
  for (let r = 0; r < p.nReg; r++) {
    const b = bounds(p, sv, r);
    const k = b.hi - b.lo + 1;
    if (k < 2 || k > 4) continue;
    const ss = p.regSl[r]!;
    const n = ss.length;
    const res: Int8Array[] = [];
    for (let L = b.lo; L <= b.hi; L++) {
      const t = sv.slice();
      for (let j = 0; j < n; j++) t[ss[j]!] = n - j <= L ? 2 : 1;
      if (!propagate(p, t, allow).contra) res.push(t);
    }
    if (res.length < 2) continue;
    const infs: Inf[] = [];
    for (let s = 0; s < p.nS; s++) {
      if (sv[s] !== 0) continue;
      const v0 = res[0]![s]!;
      if (v0 === 0) continue;
      if (res.every((t) => t[s] === v0)) infs.push({ s, v: v0 as 1 | 2, text: `この おふろが どの たかさでも ここは ${v0 === 1 ? 'くうき' : 'みず'}` });
    }
    if (infs.length) return { rule: R.CASE, infs, why: ss.flatMap((s) => p.sl[s]!.cells), lines: [] };
  }
  return null;
}

export function applyStep(sv: Int8Array, s: Step): void {
  for (const f of s.infs) sv[f.s] = f.v;
}
export function propagate(p: Puz, sv: Int8Array, allow: number, trace?: Step[], onStep?: (s: Step) => boolean): { contra: boolean; used: Record<number, number> } {
  const used: Record<number, number> = {};
  for (let guard = 0; guard < 4000; guard++) {
    if (contra(p, sv)) return { contra: true, used };
    const f = findStep(p, sv, allow);
    if (f === null) break;
    if (f === CONTRA) return { contra: true, used };
    applyStep(sv, f);
    used[f.rule] = (used[f.rule] ?? 0) + 1;
    trace?.push(f);
    if (onStep && onStep(f)) break;
  }
  return { contra: contra(p, sv), used };
}
const decided = (sv: ArrayLike<number>): boolean => {
  for (let i = 0; i < sv.length; i++) if (sv[i] === 0) return false;
  return true;
};
/** 手筋だけで（allow の 範囲で）最後まで 解けるか。used は 手筋ごとの 使った 回数 */
export function humanSolve(p: Puz, allow: number, disabled?: ReadonlySet<number>, from?: Int8Array): { solved: boolean; used: Record<number, number>; sv: Int8Array; unknown: number } {
  let a = allow;
  if (disabled) for (const r of disabled) a &= ~(1 << r);
  const sv = from ? from.slice() : initSv(p);
  const r = propagate(p, sv, a);
  let unknown = 0;
  for (let s = 0; s < p.nS; s++) if (sv[s] === 0) unknown++;
  return { solved: !r.contra && decided(sv) && validate(p, sv), used: r.used, sv, unknown };
}

// ---------------------------------------------------------------- 完成の 検算
/** 全体の 検算（実装 A 側）: sv が 2 の スライスを みず、それ以外を くうきと みて、ぜんぶの ルールを みたすか */
export function validate(p: Puz, sv: ArrayLike<number>): boolean {
  for (let s = 0; s < p.nS; s++) if (p.lock[s] && p.lock[s] !== (sv[s] === 2 ? 2 : 1)) return false;
  for (let r = 0; r < p.nReg; r++) {
    const ss = p.regSl[r]!;
    let seenWater = false;
    for (const s of ss) {
      if (sv[s] === 2) seenWater = true;
      else if (seenWater) return false; // みずの したに くうき
    }
  }
  for (const line of p.lines) {
    if (line.clue < 0) continue;
    let c = 0;
    for (const e of line.ents) if (sv[e.s] === 2) c += e.wt;
    if (c !== line.clue) return false;
  }
  return true;
}
export const isSolved = (p: Puz, val: ArrayLike<number>): boolean => {
  const sv = svOf(p, val);
  return validate(p, sv);
};
/** マスの 状態が スライスごとに そろって いるか（画面の 検査） */
export const solString = (p: Puz, sv: ArrayLike<number>): string => Array.from({ length: p.N }, (_, i) => (p.sOf[i]! >= 0 && sv[p.sOf[i]!] === 2 ? '#' : '.')).join('');

/** 解を すべて（limit まで）。実装 A: 手筋の 伝播（ためしてみる・ばあいわけ 以外）+ 深さ優先。 */
export function solveAll(p: Puz, limit = 2): string[] {
  const sols: string[] = [];
  const rec = (sv: Int8Array): void => {
    if (sols.length >= limit) return;
    if (propagate(p, sv, BASE_RULES).contra) return;
    let best = -1;
    let bn = 99;
    for (let r = 0; r < p.nReg; r++) {
      const b = bounds(p, sv, r);
      const k = b.hi - b.lo + 1;
      if (k > 1 && k < bn) {
        bn = k;
        const ss = p.regSl[r]!;
        const n = ss.length;
        // 真ん中の まだの スライス
        const cand = ss.filter((s, j) => sv[s] === 0 && n - j > b.lo && n - j <= b.hi);
        best = cand.length ? cand[Math.floor(cand.length / 2)]! : -1;
      }
    }
    if (best < 0) {
      if (validate(p, sv) && decided(sv)) sols.push(solString(p, sv));
      return;
    }
    for (const x of [2, 1]) {
      const nx = sv.slice();
      nx[best] = x;
      rec(nx);
    }
  };
  rec(initSv(p));
  return sols;
}

// ---------------------------------------------------------------- まちがい検出
export interface Errs {
  cells: Set<number>;
  lines: Set<number>; // かずが 合わなく なった 行・列
}
/** ルールに 反することが たしかな マスを 返す。正解に 向かう 途中の 状態では 何も 出さない（偽の 赤は 出さない）。 */
export function errorsOf(p: Puz, val: ArrayLike<number>): Errs {
  const cells = new Set<number>();
  const lines = new Set<number>();
  const sv = svOf(p, val);
  // みずの したに くうき
  for (let r = 0; r < p.nReg; r++) {
    const ss = p.regSl[r]!;
    for (let a = 0; a < ss.length; a++) {
      if (sv[ss[a]!] !== 2) continue;
      for (let b = a + 1; b < ss.length; b++) {
        if (sv[ss[b]!] !== 1) continue;
        for (const i of p.sl[ss[a]!]!.cells) cells.add(i);
        for (const i of p.sl[ss[b]!]!.cells) cells.add(i);
      }
    }
  }
  p.lines.forEach((line, li) => {
    if (line.clue < 0) return;
    let w = 0;
    let free = 0;
    for (const e of line.ents) {
      if (sv[e.s] === 2) w += e.wt;
      if (sv[e.s] !== 1) free += e.wt;
    }
    if (w > line.clue) {
      lines.add(li);
      for (const e of line.ents) if (sv[e.s] === 2) for (const i of p.sl[e.s]!.cells) cells.add(i);
    } else if (free < line.clue) {
      lines.add(li);
      for (const e of line.ents) if (sv[e.s] === 1) for (const i of p.sl[e.s]!.cells) cells.add(i);
    }
  });
  return { cells, lines };
}

// ---------------------------------------------------------------- ヒント
export type Hint =
  | { kind: 'done' }
  | { kind: 'mistake'; cells: number[]; text: string }
  | { kind: 'move'; rule: number; name: string; text: string; cells: number[]; lines: number[]; water: number[]; air: number[] };

/** val = 今の 盤（0 / 1 / 2）。sol = 正解（'#' / '.'）。 */
export function hintFor(p: Puz, val: ArrayLike<number>, sol: string, allow: number): Hint {
  const sv = svOf(p, val);
  const wOnly = Int8Array.from(sv, (v) => (v === 2 ? 2 : 0));
  if (validate(p, wOnly)) return { kind: 'done' };
  const wrong: number[] = [];
  let anyWater = false;
  for (let s = 0; s < p.nS; s++) {
    const truth = sol[p.sl[s]!.cells[0]!] === '#' ? 2 : 1;
    if (sv[s] !== 0 && sv[s] !== truth) {
      wrong.push(...p.sl[s]!.cells);
      if (sv[s] === 2) anyWater = true;
    }
  }
  if (wrong.length) return { kind: 'mistake', cells: wrong, text: anyWater ? 'ここの みずは ちがうみたい（オレンジの ところ）。けすか、もどして みて' : 'ここの くうきの しるしは ちがうみたい。ここは みずだよ' };
  const cur = sv.slice();
  const f = findStep(p, cur, allow);
  if (f && f !== CONTRA) {
    const m = RULE_BY_ID[f.rule]!;
    const cellsOf2 = (v: number): number[] => f.infs.filter((x) => x.v === v).flatMap((x) => p.sl[x.s]!.cells);
    return { kind: 'move', rule: f.rule, name: m.name, text: f.infs[0]!.text ?? m.text, cells: f.why, lines: f.lines, water: cellsOf2(2), air: cellsOf2(1) };
  }
  // 手筋で 進めない とき（ふつうは 起きない）: 正解の みずを 1 つ 教える
  for (let s = 0; s < p.nS; s++) if (sv[s] === 0 && sol[p.sl[s]!.cells[0]!] === '#') return { kind: 'move', rule: -1, name: 'ここは みず', text: 'ここは みず', cells: [], lines: [], water: p.sl[s]!.cells.slice(), air: [] };
  return { kind: 'done' };
}

// ---------------------------------------------------------------- でたらめ成功率
/** おふろごとに 水位を でたらめに えらんで ぴったり あたる 確率の 常用対数の 符号を かえた もの（はじめから みず・くうきの おふろは 候補が へる）。 */
export function randomLog10(p: Puz): number {
  let s = 0;
  for (let r = 0; r < p.nReg; r++) {
    const ss = p.regSl[r]!;
    const n = ss.length;
    let cand = 0;
    for (let L = 0; L <= n; L++) {
      let ok = true;
      ss.forEach((sl, j) => {
        const v = p.lock[sl]!;
        if (v && v !== (n - j <= L ? 2 : 1)) ok = false;
      });
      if (ok) cand++;
    }
    s += Math.log10(Math.max(1, cand));
  }
  return s;
}

// ---------------------------------------------------------------- 画面用の 小道具
export function lineProgress(p: Puz, val: ArrayLike<number>): { done: number; all: number } {
  const sv = svOf(p, val);
  let done = 0;
  let all = 0;
  for (const line of p.lines) {
    if (line.clue <= 0) continue;
    all++;
    let c = 0;
    for (const e of line.ents) if (sv[e.s] === 2) c += e.wt;
    if (c === line.clue) done++;
  }
  return { done, all };
}
export function doneLines(p: Puz, val: ArrayLike<number>): Set<number> {
  const sv = svOf(p, val);
  const o = new Set<number>();
  p.lines.forEach((line, li) => {
    if (line.clue <= 0) return;
    let c = 0;
    for (const e of line.ents) if (sv[e.s] === 2) c += e.wt;
    if (c === line.clue) o.add(li);
  });
  return o;
}

/** 面の 説明（1 面目は ワールドの 説明、2〜5 面目は その 面で 使う いちばん あたらしい 手筋）。 */
export function tipFor(wi: number, li: number, use: number[]): string {
  if (li === 0) return WORLD_TEXT[wi]!.teach;
  const cand = use.filter((r) => r !== R.GRAV && r !== R.COUNT);
  if (!cand.length) return '';
  cand.sort((a, b) => RULE_BY_ID[b]!.world - RULE_BY_ID[a]!.world || b - a);
  return `手筋「${RULE_BY_ID[cand[0]!]!.name}」`;
}
export { lineFeasible };
