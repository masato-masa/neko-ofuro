import { R } from '../src/logic.ts';

// 面の 設計図（build-levels と audit が 共有）。 1 ワールド = 5 面。
export interface Plan {
  sizes: [number, number][]; // 盤の 大きさ（幅, 高さ）（面ごと）
  need: Record<number, number>; // 面（0 始まり）→ その 面で なければ 解けない 手筋
  area: number; // おふろ 1 つの 平均の マス数（小さい ほど おふろが 多い）
  vert: number; // おふろが たてに のびる 重み
  rocks: number[]; // いわの 数（面ごと）
  givens: boolean; // はじめから みず・くうきを 置いて よい（W4〜）
  needGiv?: number[]; // 面（0 始まり）→ はじめの しるしが さいてい これだけ ひつよう
  hide: boolean; // かずを ？に して よい（W5〜）
  hideMax?: number; // ？に する かずの 上限
  K: number; // 候補を 集める 数
  Kface?: Record<number, number>;
  tries: number; // 試す 回数の 上限
}
const Z = [0, 0, 0, 0, 0];
export const PLAN: Plan[] = [
  { sizes: [[6, 6], [6, 6], [7, 7], [7, 7], [7, 7]], need: { 0: R.GRAV }, area: 7, vert: 2, rocks: Z, givens: false, hide: false, K: 200, tries: 30000 },
  { sizes: [[7, 7], [7, 7], [7, 7], [8, 8], [8, 8]], need: { 0: R.FIT }, area: 6.5, vert: 2, rocks: Z, givens: false, hide: false, K: 200, tries: 40000 },
  { sizes: [[7, 7], [8, 8], [8, 8], [8, 8], [8, 8]], need: { 0: R.LEVEL }, area: 6, vert: 2, rocks: Z, givens: false, hide: false, K: 200, tries: 60000 },
  { sizes: [[8, 8], [8, 8], [8, 8], [8, 8], [9, 9]], need: {}, area: 5, vert: 1.5, rocks: Z, givens: true, needGiv: [2, 1, 1, 1, 1], hide: false, K: 300, tries: 80000 },
  { sizes: [[8, 8], [9, 9], [9, 9], [9, 9], [9, 9]], need: { 0: R.TOTAL, 1: R.TOTAL, 2: R.TOTAL, 3: R.TOTAL, 4: R.TOTAL }, area: 4.8, vert: 1.5, rocks: Z, givens: true, hide: true, hideMax: 1, K: 300, tries: 60000 },
  { sizes: [[9, 9], [9, 9], [9, 9], [9, 9], [9, 9]], need: { 0: R.TRY }, area: 4.5, vert: 1.5, rocks: Z, givens: true, hide: true, K: 300, tries: 60000 },
  { sizes: [[9, 9], [9, 9], [9, 9], [10, 10], [10, 10]], need: { 0: R.CASE }, area: 4.2, vert: 1.5, rocks: Z, givens: true, hide: true, K: 300, tries: 80000 },
  { sizes: [[9, 9], [10, 10], [10, 10], [10, 10], [10, 10]], need: {}, area: 4, vert: 1.5, rocks: [5, 5, 6, 6, 7], givens: true, hide: true, K: 200, tries: 80000 },
];
