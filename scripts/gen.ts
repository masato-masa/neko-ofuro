// 候補 1 つを 作る（build-levels と 試験用の スクリプトが 共有）。
import { R, humanSolve, levelAllow, puzOf, randomLog10, type LevelDef } from '../src/logic.ts';
import type { Plan } from './plan.ts';

export interface Cand {
  def: LevelDef;
  odds: number;
  nGiv: number;
  nHid: number;
}
export const why: Record<string, number> = {};
const no = (k: string): null => {
  why[k] = (why[k] ?? 0) + 1;
  return null;
};
const shuffle = <T>(a: T[], rnd: () => number): T[] => {
  for (let k = a.length - 1; k > 0; k--) {
    const q = Math.floor(rnd() * (k + 1));
    [a[k], a[q]] = [a[q]!, a[k]!];
  }
  return a;
};

/** 盤を おふろ（つながった マスの かたまり）に 区切る。いわは -1。できなければ null */
export function makeRegions(W: number, H: number, rnd: () => number, area: number, vert: number, nRock: number): Int16Array | null {
  const N = W * H;
  const rm = new Int16Array(N).fill(-2);
  const idx = shuffle(Array.from({ length: N }, (_, i) => i), rnd);
  for (let k = 0; k < nRock; k++) rm[idx[k]!] = -1;
  const free = idx.slice(nRock);
  const nReg = Math.max(2, Math.round(free.length / area));
  const cells: number[][] = [];
  for (let r = 0; r < nReg; r++) {
    rm[free[r]!] = r;
    cells.push([free[r]!]);
  }
  let left = free.length - nReg;
  const active = new Set<number>(cells.keys());
  while (left > 0) {
    if (!active.size) return null;
    const ids = [...active];
    const wts = ids.map((r) => Math.pow(1 / cells[r]!.length, 0.7));
    let t = rnd() * wts.reduce((a, b) => a + b, 0);
    let pick = ids[0]!;
    for (let k = 0; k < ids.length; k++) {
      t -= wts[k]!;
      if (t <= 0) {
        pick = ids[k]!;
        break;
      }
    }
    const cand: [number, number][] = [];
    for (const c of cells[pick]!) {
      const x = c % W;
      const y = Math.floor(c / W);
      const nb: [number, boolean][] = [];
      if (y > 0) nb.push([c - W, true]);
      if (y < H - 1) nb.push([c + W, true]);
      if (x > 0) nb.push([c - 1, false]);
      if (x < W - 1) nb.push([c + 1, false]);
      for (const [d, v] of nb) if (rm[d] === -2) cand.push([d, v ? vert : 1]);
    }
    if (!cand.length) {
      active.delete(pick);
      continue;
    }
    let tt = rnd() * cand.reduce((a, b) => a + b[1], 0);
    let ch = cand[0]![0];
    for (const [d, wgt] of cand) {
      tt -= wgt;
      if (tt <= 0) {
        ch = d;
        break;
      }
    }
    rm[ch] = pick;
    cells[pick]!.push(ch);
    left--;
  }
  return rm;
}

/** 水位 lv[r]（下から 何行が みずか）から 正解と かずを つくる */
export function defOf(id: string, W: number, H: number, rm: Int16Array, lv: number[]): LevelDef {
  const sol: string[] = new Array(W * H).fill('.');
  const rows: number[][] = [];
  for (let r = 0; r < lv.length; r++) {
    const ys = new Set<number>();
    for (let i = 0; i < W * H; i++) if (rm[i] === r) ys.add(Math.floor(i / W));
    rows.push([...ys].sort((a, b) => a - b));
  }
  for (let i = 0; i < W * H; i++) {
    const r = rm[i]!;
    if (r < 0) continue;
    const rs = rows[r]!;
    const j = rs.indexOf(Math.floor(i / W));
    if (rs.length - j <= lv[r]!) sol[i] = '#';
  }
  const rk = new Array<number>(H).fill(0);
  const ck = new Array<number>(W).fill(0);
  sol.forEach((c, i) => {
    if (c === '#') {
      rk[Math.floor(i / W)]!++;
      ck[i % W]!++;
    }
  });
  return { id, w: W, h: H, rm: Array.from(rm), rk, ck, giv: '.'.repeat(W * H), sol: sol.join(''), use: [] };
}

export function attempt(wi: number, j: number, pl: Plan, rnd: () => number): Cand | null {
  const [W, H] = pl.sizes[j]!;
  const N = W * H;
  const allow = levelAllow(wi, j);
  const need = pl.need[j];
  const rm = makeRegions(W, H, rnd, pl.area, pl.vert, pl.rocks[j]!);
  if (!rm) return no('regions');
  const nReg = Math.max(...rm) + 1;
  const nrows: number[] = [];
  for (let r = 0; r < nReg; r++) {
    const ys = new Set<number>();
    for (let i = 0; i < N; i++) if (rm[i] === r) ys.add(Math.floor(i / W));
    nrows.push(ys.size);
  }
  if (nrows.filter((n) => n === 1).length > Math.ceil(nReg * 0.3)) return no('flat');
  const lv = nrows.map((n) => Math.floor(rnd() * (n + 1)));
  const id = `${wi + 1}-${j + 1}`;
  let def = defOf(id, W, H, rm, lv);
  if (def.sol.indexOf('#') < 0) return no('dry');
  const A = need !== undefined ? allow & ~(1 << need) : allow;
  const solvedBy = (d: LevelDef, al: number): boolean => humanSolve(puzOf(d), al).solved;
  const mkGiv = (d: LevelDef, g: string[]): LevelDef => ({ ...d, giv: g.join('') });
  const giv: string[] = new Array(N).fill('.');
  if (!pl.givens && !pl.hide) {
    if (!solvedBy(def, allow)) return no('unsolved');
    if (need !== undefined && solvedBy(def, A)) return no('need');
  } else {
    const needGiv = pl.needGiv?.[j] ?? 0;
    if (needGiv > 0 && solvedBy(def, allow)) return no('givFree');
    // A（その ワールドで ならう 手筋 X なし）で 解けるまで はじめの しるしを 足す
    let solved = false;
    for (let guard = 0; guard < 60; guard++) {
      const p = puzOf(mkGiv(def, giv));
      const hs = humanSolve(p, A);
      if (hs.solved) {
        solved = true;
        break;
      }
      if (!pl.givens) break;
      const un: number[] = [];
      hs.sv.forEach((v, s) => {
        if (v === 0) un.push(s);
      });
      if (!un.length) break;
      const s = un[Math.floor(rnd() * un.length)]!;
      const v = def.sol[p.sl[s]!.cells[0]!] === '#' ? 'w' : 'a';
      for (const c of p.sl[s]!.cells) giv[c] = v;
    }
    if (!solved) return no('addGiv');
    const reduce = (al: number): void => {
      if (pl.givens) {
        const gs = shuffle(giv.map((g, i) => (g !== '.' ? i : -1)).filter((i) => i >= 0), rnd);
        for (const i of gs) {
          if (giv[i] === '.') continue;
          const p = puzOf(mkGiv(def, giv));
          const cs = p.sl[p.sOf[i]!]!.cells;
          const save = cs.map((c) => giv[c]!);
          for (const c of cs) giv[c] = '.';
          if (!solvedBy(mkGiv(def, giv), al)) cs.forEach((c, k) => (giv[c] = save[k]!));
        }
      }
      if (pl.hide && !(need === R.TOTAL && al === A)) {
        const order = shuffle(Array.from({ length: H + W }, (_, k) => k), rnd);
        let nh = def.rk.concat(def.ck).filter((x) => x < 0).length;
        for (const k of order) {
          if (pl.hideMax !== undefined && nh >= pl.hideMax) break;
          const keep = k < H ? def.rk[k]! : def.ck[k - H]!;
          if (keep < 0) continue;
          const d2 = { ...def, rk: def.rk.slice(), ck: def.ck.slice() };
          if (k < H) d2.rk[k] = -1;
          else d2.ck[k - H] = -1;
          if (!solvedBy(mkGiv(d2, giv), al)) continue;
          if (need === R.TOTAL && solvedBy(mkGiv(d2, giv), A)) continue;
          def = d2;
          nh++;
        }
      }
    };
    reduce(A);
    if (need !== undefined) reduce(allow);
    def = mkGiv(def, giv);
    if (need !== undefined && solvedBy(def, A)) return no('need');
    if (needGiv > 0 && new Set(giv.map((g, i) => (g !== '.' ? puzOf(def).sOf[i] : -1)).filter((x) => x! >= 0)).size < needGiv) return no('fewGiv');
  }
  const p = puzOf(def);
  const hs = humanSolve(p, allow);
  if (!hs.solved) return no('final');
  if (need !== undefined && (hs.used[need] ?? 0) < 1) return no('needUse');
  def = { ...def, use: Object.keys(hs.used).map(Number).sort((a, b) => a - b) };
  const nGiv = new Set(def.giv.split('').map((g, i) => (g !== '.' ? p.sOf[i]! : -1)).filter((x) => x >= 0)).size;
  return { def, odds: randomLog10(p), nGiv, nHid: def.rk.concat(def.ck).filter((x) => x < 0).length };
}
