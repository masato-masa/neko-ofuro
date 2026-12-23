import { getLevel, nextLevelId, worldIndexOf, ALL_LEVELS } from '../../levels.ts';
import { R, cellsOf, doneLines, errorsOf, hintFor, initSv, isSolved, levelAllow, lineProgress, puzOf, svOf, tipFor, type Errs, type Hint } from '../../logic.ts';
import { animate } from 'motion';
import { bathCat, bubbleCell, bubUrl, clueCat, dropUrl, mix, noiseImage, rockCell, tileCell, winArtHtml, waterBoardCell, waterPatterns } from '../art.ts';
import { iconBack, iconBubble, iconDrop, iconGear, iconHelp, iconHint, iconPaw, iconReset, iconUndo } from '../icons.ts';
import { applyBg, themeOf } from '../theme.ts';
import { openHelpSheet, openSettingsSheet } from '../sheets.ts';
import { sfx } from '../sfx.ts';
import { Stroke, type Env } from '../touch.ts';
import type { Deps } from '../types.ts';


/** 画面の見出し用: 全ステージを通した番号（1 始まり） */
const stageNo = (id: string): number => ALL_LEVELS.findIndex((l) => l.id === id) + 1;
/** 難易度の肉球（1〜5）。面はワールド順に難しくなるので、40 面を 8 面ごとに 1 段（にゃんどくと同じ表示） */
const bandOf = (id: string): number => Math.min(5, Math.max(1, Math.ceil(stageNo(id) / 8)));
const reduced = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const MAX_T = 64; // 1 マスの最大（px）
const MIN_T = 22;
const PAD_MIN = 3; // 盤の ふちの 余白（px）。すきまが あるときだけ PAD_MAX まで ひろげる
const PAD_MAX = 14;
const SPRING_PUT = { type: 'spring', stiffness: 620, damping: 20, mass: 0.7 } as const; // にゃんどくの 猫を おく バネ
const SPRING_MARK = { type: 'spring', stiffness: 760, damping: 28, mass: 0.6 } as const;
const SPRING_CARD = { type: 'spring', stiffness: 420, damping: 26 } as const;
const GUT = 0.82; // ふちの かずの 帯の 幅（マスの 何倍か）
const SVGNS = 'http://www.w3.org/2000/svg';
const HINT = '#ff9d2e';
export function renderGame(root: HTMLElement, levelId: string, deps: Deps): () => void {
  const def = getLevel(levelId);
  if (!def) {
    deps.go({ screen: 'home' });
    return () => {};
  }
  const level = def;
  const { w, h } = level;
  const wi = worldIndexOf(level.id);
  const li = Number(level.id.split('-')[1]) - 1;
  const next = nextLevelId(level.id);
  const noMotion = reduced();
  const th = themeOf(wi);
  applyBg(th.bg);
  const P = puzOf(level);
  const allow = levelAllow(wi, li);

  // ---- 状態 ----（0 まだ / 1 くうき / 2 みず）。同じ おふろの 同じ 行の マスは いつも 同じ 状態
  let st = cellsOf(P, initSv(P));
  let undoStack: Uint8Array[] = [];
  let stash: { cur: Uint8Array; undo: Uint8Array[] } | null = null;
  let cleared = false;
  let disposed = false;
  let hintsUsed = 0;
  let curHint: Hint | null = null;
  let hintStage = 1; // 1 = どの あたりか だけ、2 = 答えの マスまで
  let hintTimer = 0;
  let noteTimer = 0;
  let overlayTimer = 0;
  let t = 36;
  let g = 30; // ふちの かずの 帯（px）
  let pad = PAD_MIN;
  let brush: 1 | 2 = 2;
  let errs: Errs = { cells: new Set(), lines: new Set() };
  const saved = deps.store.progress(level.id);
  if (saved && saved.s.length === P.N) {
    st = cellsOf(P, svOf(P, Int8Array.from(saved.s, Number)));
    hintsUsed = saved.h;
  }
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number): void => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!disposed) fn();
    }, ms);
    timers.add(id);
  };

  // ---- DOM ----
  root.innerHTML = `
    <div class="app game-screen">
      <header class="header">
        <div class="header-row">
          <div class="header-left"><button class="icon-btn back-btn" type="button" aria-label="戻る">${iconBack()}</button></div>
          <h1 class="title">ステージ ${stageNo(level.id)}</h1>
          <div class="header-actions">
            <button class="icon-btn help-btn" type="button" aria-label="遊びかた">${iconHelp()}</button>
            <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
          </div>
        </div>
        <div class="status-bar"><span class="stat prog" aria-label="数のようす"></span><span class="stat" aria-label="難易度 ${bandOf(level.id)} / 5"><span class="stat-label">難易度</span><span class="difficulty-paws">${[1, 2, 3, 4, 5].map((i) => iconPaw(i <= bandOf(level.id))).join('')}</span></span></div>
      </header>
      <div class="board-wrap"><div class="stage"><i class="steam s0"></i><i class="steam s1"></i><i class="steam s2"></i><i class="steam s3"></i><svg class="board" xmlns="${SVGNS}" role="img" aria-label="盤。おふろのマスをタップして水を置く。なぞるとまとめて置ける"></svg></div><p class="msg" aria-live="polite"></p></div>
      <p class="sr-only" aria-live="polite"></p>
      <footer class="footer tools">
        <div class="mode" role="group" aria-label="置くもの">
          <button class="mode-btn" type="button" data-brush="2" aria-pressed="true">${iconDrop()}水</button>
          <button class="mode-btn" type="button" data-brush="1" aria-pressed="false">${iconBubble()}空気</button>
        </div>
        <button class="tool undo-btn" type="button" aria-label="一つ戻す" disabled>${iconUndo()}</button>
        <button class="tool retry-btn" type="button" aria-label="やり直し">${iconReset()}</button>
        <button class="tool hint-btn" type="button" aria-label="ヒント">${iconHint()}</button>
      </footer>
      <div class="overlay game-message" hidden>
        <div class="sheet message-card">
          <div class="message-art">${winArtHtml()}</div>
          <p class="message-title">いいゆだった！</p>
          <p class="message-sub"></p>
          <div class="message-buttons">
            <button class="sheet-btn next-btn" type="button">次へ</button>
            <button class="sheet-link home-btn2" type="button">ホームへ</button>
          </div>
        </div>
      </div>
    </div>`;
  const q = <T extends HTMLElement>(sel2: string): T => root.querySelector<T>(sel2)!;
  const wrap = q('.board-wrap');
  const stage = q('.stage');
  const board = root.querySelector<SVGSVGElement>('.board')!;
  const msgEl = q('.msg');
  const srEl = q('.sr-only');
  const undoBtn = q<HTMLButtonElement>('.undo-btn');
  const progEl = q('.prog');
  if (!next) q('.next-btn').setAttribute('hidden', '');

  const mk = (tag: string, attrs: Record<string, string | number>, parent?: Element): SVGElement => {
    const e = document.createElementNS(SVGNS, tag);
    for (const [a, v] of Object.entries(attrs)) e.setAttribute(a, String(v));
    parent?.appendChild(e);
    return e;
  };
  // レイヤー: タイル → みず → くうきの しるし → おふろの 線 → 猫（かず）→ まちがい → ヒント
  const defs = mk('defs', {}, board);
  const defsW = mk('defs', {}, board);
  const gBg = mk('g', { class: 'l-bg' }, board);
  const gPud = mk('g', { class: 'l-pud', 'pointer-events': 'none' }, board);
  const gMark = mk('g', { class: 'l-mark', 'pointer-events': 'none' }, board);
  const gLine = mk('g', { class: 'l-line', 'pointer-events': 'none' }, board);
  const gCat = mk('g', { class: 'l-cat', 'pointer-events': 'none' }, board);
  const gWin = mk('g', { class: 'l-win', 'pointer-events': 'none' }, board);
  const gErr = mk('g', { class: 'l-err', 'pointer-events': 'none' }, board);
  const gHint = mk('g', { class: 'l-hint', 'pointer-events': 'none' }, board);
  const ox = (i: number): number => pad + (i % w) * t;
  const oy = (i: number): number => pad + g + Math.floor(i / w) * t;
  const rad = (): number => Math.max(2, t * 0.1);
  const rc = (i: number): number => P.rm[i]!;
  // おふろの 色（となりあう おふろは ちがう 色）
  const tint: number[] = (() => {
    const out = new Array<number>(P.nReg).fill(-1);
    for (let r = 0; r < P.nReg; r++) {
      const used = new Set<number>();
      for (let i = 0; i < P.N; i++) {
        if (rc(i) !== r) continue;
        for (const j of [i - w, i + w, i % w > 0 ? i - 1 : -1, i % w < w - 1 ? i + 1 : -1]) if (j >= 0 && j < P.N && rc(j) >= 0 && rc(j) !== r && out[rc(j)]! >= 0) used.add(out[rc(j)]!);
      }
      let c = 0;
      while (used.has(c)) c++;
      out[r] = c % th.tiles.length;
    }
    return out;
  })();
  const editable = (i: number): boolean => !cleared && P.sOf[i]! >= 0 && !P.lock[P.sOf[i]!];
  // 水は 下から たまるので、ルール上 決まる ところも 一緒に 変える:
  // みず → 同じ おふろの それより 下も みず / くうき → それより 上も くうき / 消す → それより 上の みずも 消す。
  // はじめの しるし（lock）の スライスは さわらない。
  const putSlice = (i: number, v: number): void => {
    const s0 = P.sOf[i]!;
    const { reg, j } = P.sl[s0]!;
    const ss = P.regSl[reg]!;
    for (let k = 0; k < ss.length; k++) {
      const s = ss[k]!;
      if (s !== s0 && P.lock[s]) continue;
      let nv = -1;
      if (k === j) nv = v;
      else if (v === 2 && k > j) nv = 2;
      else if (v === 1 && k < j) nv = 1;
      else if (v === 0 && k < j && st[P.sl[s]!.cells[0]!] === 2) nv = 0;
      if (nv >= 0) for (const c of P.sl[s]!.cells) st[c] = nv;
    }
  };

  // ---- 描く ----
  const drawFloor = (): void => {
    gBg.replaceChildren();
    gLine.replaceChildren();
    const gx = pad;
    const gy = pad + g;
    const gw = w * t;
    const gh = h * t;
    defs.innerHTML =
      th.tiles.map((c, k) => `<linearGradient id="tl${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(c, '#ffffff', 0.45)}"/><stop offset="1" stop-color="${mix(c, th.grout, 0.38)}"/></linearGradient>`).join('') +
      `<pattern id="nz" width="96" height="96" patternUnits="userSpaceOnUse"><image href="${noiseImage()}" width="96" height="96"/></pattern>` +
      waterPatterns(gx, gy, t) +
      `<linearGradient id="rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${th.woodHi}"/><stop offset=".5" stop-color="${th.wood}"/><stop offset="1" stop-color="${th.woodLo}"/></linearGradient>`;
    let f = '';
    const lane = Math.min(10, g / 2);
    f += `<rect x="${gx}" y="${pad}" width="${gw}" height="${g - 3}" rx="${lane}" fill="${th.plate}" />`;
    f += `<rect x="${gx + gw + 3}" y="${gy}" width="${g - 3}" height="${gh}" rx="${lane}" fill="${th.plate}" />`;
    f += `<rect x="${gx}" y="${gy + 2.5}" width="${gw}" height="${gh}" rx="${Math.max(3, t * 0.14)}" fill="${th.woodLo}" fill-opacity=".22" />`;
    for (let i = 0; i < P.N; i++) {
      if (rc(i) < 0) f += `<rect x="${ox(i)}" y="${oy(i)}" width="${t}" height="${t}" fill="${mix(th.grout, '#8f897e', 0.3)}" data-role="rock" data-cell="${i}" /><g transform="translate(${ox(i)} ${oy(i)})" data-role="rockart" data-cell="${i}">${rockCell(t)}</g>`;
      else f += `<g data-role="cell" data-cell="${i}">${tileCell(ox(i), oy(i), t, tint[rc(i)]!, th)}</g>`;
    }
    f += `<rect x="${gx}" y="${gy}" width="${gw}" height="${gh}" fill="url(#nz)" pointer-events="none" />`;
    gBg.innerHTML = f;
    // おふろの ふち（木）: かげ → 木 → ハイライト。外わくは すこし 太く
    let e = '';
    for (let i = 0; i < P.N; i++) {
      const r = Math.floor(i / w);
      const c = i % w;
      if (c < w - 1 && rc(i) !== rc(i + 1)) e += `M${ox(i) + t} ${oy(i)}v${t}`;
      if (r < h - 1 && rc(i) !== rc(i + w)) e += `M${ox(i)} ${oy(i) + t}h${t}`;
    }
    const sw = Math.max(2.4, t * 0.1);
    const rr = Math.max(4, t * 0.16);
    const frame = `M${gx + rr} ${gy}H${gx + gw - rr}Q${gx + gw} ${gy} ${gx + gw} ${gy + rr}V${gy + gh - rr}Q${gx + gw} ${gy + gh} ${gx + gw - rr} ${gy + gh}H${gx + rr}Q${gx} ${gy + gh} ${gx} ${gy + gh - rr}V${gy + rr}Q${gx} ${gy} ${gx + rr} ${gy}Z`;
    const stroke = (d: string, color: string, wd: number, op = 1, dx = 0, dy = 0): void => {
      mk('path', { d, stroke: color, 'stroke-width': wd, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-opacity': op, fill: 'none', transform: dx || dy ? `translate(${dx} ${dy})` : '' }, gLine);
    };
    stroke(e, th.woodLo, sw + 1.2, 0.3, 0, sw * 0.28);
    stroke(frame, th.woodLo, sw * 1.2 + 1.2, 0.3, 0, sw * 0.3);
    stroke(e, th.wood, sw);
    stroke(frame, 'url(#rim)', sw * 1.2);
    stroke(e, th.woodHi, sw * 0.3, 0.85, -sw * 0.16, -sw * 0.18);
    stroke(frame, th.woodHi, sw * 0.32, 0.8, 0, -sw * 0.2);
  };
  const dryEls = new Set<number>();
  const drawMarks = (animateNew: boolean): void => {
    gMark.replaceChildren();
    const now = new Set<number>();
    for (let i = 0; i < P.N; i++) {
      if (st[i] !== 1) continue;
      now.add(i);
      const bad = errs.cells.has(i);
      const fixed = P.lock[P.sOf[i]!] === 1;
      const e = mk('g', { 'data-role': 'dry', 'data-cell': i }, gMark);
      let inner = `<g class="pc-in" style="transform-origin:${ox(i) + t / 2}px ${oy(i) + t / 2}px">`;
      if (bad) inner += `<rect x="${ox(i) + 1.5}" y="${oy(i) + 1.5}" width="${t - 3}" height="${t - 3}" rx="${rad()}" fill="#e5484d" fill-opacity="0.14" stroke="#d12f3a" stroke-width="2" />`;
      inner += `<g transform="translate(${ox(i)} ${oy(i)})">${bubbleCell(t, fixed ? '#6f93ad' : '', bad, fixed, th)}</g></g>`;
      e.innerHTML = inner;
      if (animateNew && !noMotion && !dryEls.has(i)) animate(e.firstElementChild as SVGElement, { scale: [0.3, 1], opacity: [0.2, 1] }, SPRING_MARK);
    }
    dryEls.clear();
    for (const i of now) dryEls.add(i);
  };
  const wetEls = new Set<number>();
  const drawWater = (animateNew: boolean): void => {
    gPud.replaceChildren();
    const y0 = new Map<number, number>();
    const y1 = new Map<number, number>();
    for (let i = 0; i < P.N; i++) {
      if (st[i] !== 2) continue;
      const r = rc(i);
      y0.set(r, Math.min(y0.get(r) ?? 1e9, oy(i)));
      y1.set(r, Math.max(y1.get(r) ?? -1, oy(i) + t));
    }
    defsW.innerHTML = [...y0].map(([r, a]) => `<linearGradient id="wg${r}" gradientUnits="userSpaceOnUse" x1="0" y1="${a}" x2="0" y2="${y1.get(r)! + t * 0.2}"><stop offset="0" stop-color="${th.water[0]}"/><stop offset=".5" stop-color="${th.water[1]}"/><stop offset="1" stop-color="${th.water[2]}"/></linearGradient>`).join('');
    const now = new Set<number>();
    let k = 0;
    for (let i = 0; i < P.N; i++) {
      if (st[i] !== 2) continue;
      now.add(i);
      const up = i >= w && rc(i - w) === rc(i) && st[i - w] === 2;
      const grp = mk('g', { 'data-role': 'puddle', 'data-cell': i }, gPud);
      grp.innerHTML = `<g class="pc-in" style="transform-origin:${ox(i) + t / 2}px ${oy(i) + t}px">${waterBoardCell(ox(i), oy(i), t, { top: !up, bad: errs.cells.has(i), fixed: P.lock[P.sOf[i]!] === 2, gid: `wg${rc(i)}`, th })}</g>`;
      if (animateNew && !noMotion && !wetEls.has(i)) animate(grp.firstElementChild as SVGElement, { scaleY: [0.35, 1], scaleX: [0.94, 1], opacity: [0.3, 1] }, { ...SPRING_PUT, delay: Math.min(k++, 6) * 0.02 });
    }
    wetEls.clear();
    for (const i of now) wetEls.add(i);
  };
  const hintLines = (): Set<number> => (curHint && curHint.kind === 'move' ? new Set(curHint.lines) : new Set());
  let prevDone = new Set<number>();
  let animNext = false;
  const drawCats = (animateNew = animNext): void => {
    gCat.replaceChildren();
    const done = doneLines(P, st);
    const hl = hintLines();
    P.lines.forEach((line, li) => {
      const x = line.row ? pad + w * t + 3 : pad + line.at * t;
      const y = line.row ? pad + g + line.at * t : pad;
      const state = errs.lines.has(li) ? 'over' : done.has(li) ? 'done' : hl.has(li) ? 'hint' : 'normal';
      const gg = mk('g', { transform: `translate(${x} ${y}) `, 'data-role': 'clue', 'data-line': li }, gCat);
      // 帯の 大きさに あわせて 猫を 描く（行 = 右の 帯 g × t、列 = 上の 帯 t × g）
      const sz = Math.min(t, g - 3);
      const dx = line.row ? (g - 3 - sz) / 2 : (t - sz) / 2;
      const dy = line.row ? (t - sz) / 2 : (g - 3 - sz) / 2;
      gg.innerHTML = `<g class="cat-in" style="transform-origin:${dx + sz / 2}px ${dy + sz * 0.8}px"><g transform="translate(${dx} ${dy})">${clueCat(sz, line.clue < 0 ? '?' : String(line.clue), li, state)}</g></g>`;
      if (animateNew && !noMotion && done.has(li) && !prevDone.has(li)) animate(gg.firstElementChild as SVGElement, { scale: [1.3, 1] }, { type: 'spring', stiffness: 520, damping: 12 });
    });
    prevDone = done;
  };
  const drawErrors = (): void => {
    gErr.replaceChildren();
    for (const i of errs.cells) {
      if (st[i] === 2 || st[i] === 1) continue;
      mk('rect', { x: ox(i) + 1.5, y: oy(i) + 1.5, width: t - 3, height: t - 3, rx: rad(), fill: '#e5484d', 'fill-opacity': 0.14, stroke: '#d12f3a', 'stroke-width': 2.4, class: 'err-in', 'data-role': 'err', 'data-cell': i }, gErr);
    }
  };
  const clearHint = (): void => {
    window.clearTimeout(hintTimer);
    curHint = null;
    gHint.replaceChildren();
    drawCats();
  };
  const ring = (i: number, role: string, dash: boolean, fill: boolean): void => {
    mk('rect', { x: ox(i) + 1.5, y: oy(i) + 1.5, width: t - 3, height: t - 3, rx: rad(), fill: fill ? HINT : 'none', 'fill-opacity': fill ? 0.3 : 0, stroke: HINT, 'stroke-width': 2.8, 'stroke-dasharray': dash ? '6 4' : '0', class: 'hint-ring', 'data-role': role, 'data-cell': i }, gHint);
  };
  const drawHint = (): void => {
    gHint.replaceChildren();
    drawCats();
    const hh = curHint;
    if (!hh || hh.kind === 'done') return;
    if (hh.kind === 'mistake') {
      for (const i of hh.cells) ring(i, 'hint-mistake', false, true);
      return;
    }
    for (const i of hh.cells) ring(i, 'hint-why', true, false);
    if (hintStage < 2) return;
    for (const i of hh.water) ring(i, 'hint-black', false, true);
    for (const i of hh.air) {
      ring(i, 'hint-white', false, false);
      const e = mk('g', { transform: `translate(${ox(i)} ${oy(i)})`, class: 'hint-ring', opacity: 0.95 }, gHint);
      e.innerHTML = bubbleCell(t, HINT);
    }
  };
  const drawProg = (): void => {
    const pr = lineProgress(P, st);
    progEl.innerHTML = `<span class="stat-label">揃った数</span><b class="stat-num">${pr.done}</b><span class="stat-label">/ ${pr.all}</span>`;
  };
  const layout = (): void => {
    const aw0 = wrap.clientWidth - 2;
    const ah0 = wrap.clientHeight - msgEl.offsetHeight - 6;
    t = Math.max(MIN_T, Math.min(MAX_T, Math.floor(Math.min((aw0 - PAD_MIN * 2) / (w + GUT), (ah0 - PAD_MIN * 2) / (h + GUT)))));
    g = Math.round(t * GUT);
    // 余ったぶんだけ 白い ふちを ひろげる（マスの 大きさは 変えない）
    const slack = Math.min(aw0 - (w * t + g), ah0 - (h * t + g));
    pad = Math.max(PAD_MIN, Math.min(PAD_MAX, Math.floor(slack / 2)));
    const W = w * t + g + pad * 2;
    const H = h * t + g + pad * 2;
    stage.style.width = `${W}px`;
    stage.style.height = `${H}px`;
    board.setAttribute('width', String(W));
    board.setAttribute('height', String(H));
    board.setAttribute('viewBox', `0 0 ${W} ${H}`);
    board.dataset.t = String(t);
    board.dataset.w = String(w);
    board.dataset.h = String(h);
    board.dataset.gx = String(pad);
    board.dataset.gy = String(pad + g);
    drawFloor();
    redraw(false);
    if (cleared) winScene(false);
  };
  const redraw = (animateNew = true): void => {
    animNext = animateNew;
    drawWater(animateNew);
    drawMarks(animateNew);
    drawErrors();
    drawHint();
    drawProg();
  };

  // ---- 表示 ----
  // 盤の下には、操作に応じた知らせ（ヒント・合わない数）だけを出す。面の説明・手筋の一言は出さない（2026-12-08 ユーザー指定）
  const baseMsg = (): string => '';
  const setMsg = (text: string, note = false, ms = 0): void => {
    window.clearTimeout(noteTimer);
    msgEl.textContent = text;
    msgEl.classList.toggle('note', note);
    if (ms) noteTimer = window.setTimeout(() => setMsg(baseMsg()), ms);
  };
  const refresh = (): void => {
    errs = errorsOf(P, st);
    undoBtn.disabled = (undoStack.length === 0 && !stash) || cleared;
    redraw();
  };
  const persist = (): void => {
    if (cleared) return;
    if (st.every((v, i) => v === (P.sOf[i]! >= 0 ? P.lock[P.sOf[i]!]! : 0)) && hintsUsed === 0) deps.store.dropSave(level.id);
    else deps.store.setProgress(level.id, { s: Array.from(st).join(''), h: hintsUsed });
  };

  // ---- クリア ----
  // おふろごとに 湯あがりの 猫が ぷかっと 出る（水面の ま上）。再描画（回転・リサイズ）でも 同じ 絵を 描きなおす。
  const winScene = (animateIn: boolean): void => {
    gWin.replaceChildren();
    const byTub = new Map<number, number[]>();
    for (let i = 0; i < P.N; i++) if (st[i] === 2) (byTub.get(rc(i)) ?? byTub.set(rc(i), []).get(rc(i))!).push(i);
    let k = 0;
    for (const [r, cells] of byTub) {
      const top = Math.min(...cells.map((i) => Math.floor(i / w)));
      const row = cells.filter((i) => Math.floor(i / w) === top);
      const mid = row.reduce((a, i) => a + (i % w), 0) / row.length;
      const i0 = row.reduce((best, i) => (Math.abs((i % w) - mid) < Math.abs((best % w) - mid) ? i : best), row[0]!);
      const T = t * 1.15;
      const x = ox(i0) + t / 2 - T / 2;
      const y = oy(i0) + t * 0.2 - T * 0.604;
      const e = mk('g', { transform: `translate(${x} ${y})` }, gWin);
      e.innerHTML = `<g class="win-cat" style="transform-origin:${T / 2}px ${T * 0.6}px"><g>${bathCat(T, r, th)}</g></g>`;
      if (animateIn && !noMotion) animate(e.firstElementChild as SVGElement, { scale: [0.1, 1], opacity: [0, 1], y: [10, 0] }, { type: 'spring', stiffness: 380, damping: 15, delay: 0.45 + 0.1 * k++ });
    }
  };
  const bubblesUp = (): void => {
    for (let i = 0; i < 18; i++) {
      const b = document.createElement('img');
      b.className = 'foam';
      b.alt = '';
      b.draggable = false;
      const drop = i % 6 === 5;
      b.src = drop ? dropUrl(i) : bubUrl(i);
      const sz = 12 + Math.random() * 20;
      b.style.cssText = `left:${4 + Math.random() * 92}%;bottom:${Math.random() * 30}%;width:${sz}px;height:${drop ? sz * 1.3 : sz}px;--dx:${(Math.random() - 0.5) * 40}px;animation-delay:${0.5 + Math.random() * 1.1}s;animation-duration:${2 + Math.random() * 1.6}s`;
      stage.appendChild(b);
    }
  };
  const win = (): void => {
    cleared = true;
    clearHint();
    window.clearTimeout(noteTimer);
    setMsg('');
    deps.store.record(level.id, hintsUsed);
    refresh();
    board.classList.add('solved');
    stage.classList.add('solved');
    root.classList.add('is-cleared');
    let k = 0;
    for (const grp of Array.from(gPud.querySelectorAll<SVGGElement>('.pc-in'))) {
      grp.classList.add('win');
      grp.style.setProperty('--wd', `${(k++ % 8) * 60 + 300}ms`);
    }
    winScene(true);
    later(() => sfx.clear(), noMotion ? 0 : 350);
    if (!noMotion) {
      bubblesUp();
      animate(stage, { scale: [1, 1.035, 1] }, { duration: 0.55, delay: 1.2, ease: 'easeInOut' });
    }
    srEl.textContent = '全部できあがったよ';
    overlayTimer = window.setTimeout(() => {
      if (disposed) return;
      const ov = q('.game-message');
      q('.message-sub').textContent = `ステージ ${stageNo(level.id)} 突破${hintsUsed ? ` · ヒント ${hintsUsed} 回` : ''}`;
      ov.hidden = false;
      if (noMotion) return;
      const card = q('.message-card');
      animate(card, { opacity: [0, 1], scale: [0.88, 1], y: [24, 0] }, SPRING_CARD);
      animate(q('.win-tub'), { y: [-16, 0] }, { type: 'spring', stiffness: 300, damping: 12, delay: 0.1 });
    }, noMotion ? 300 : 1500);
  };

  // ---- 書きこみ ----
  const snap = (): void => {
    undoStack.push(Uint8Array.from(st));
    if (undoStack.length > 300) undoStack.shift();
    stash = null;
  };
  const afterEdit = (v: number): void => {
    const eb = errs.cells.size + errs.lines.size;
    refresh();
    persist();
    if (isSolved(P, st)) {
      win();
      return;
    }
    if (v === 2) sfx.puddle(st.reduce((a, x) => a + (x === 2 ? 1 : 0), 0));
    else if (v === 1) sfx.dry();
    else sfx.erase();
    const now = errs.cells.size + errs.lines.size;
    if (now) {
      if (now > eb || !msgEl.classList.contains('note')) {
        setMsg('ルールに合わないところがあるよ（赤いところ）', true);
        if (now > eb) sfx.wrong();
      }
    } else if (msgEl.classList.contains('note')) setMsg(baseMsg());
  };

  // ---- ポインタ ----（判定は ui/touch.ts。測定は scripts/touch-sim.ts）
  let stroke: Stroke | null = null;
  let downId = -1;
  let snapped = false;
  const env: Env = {
    t: 36,
    w,
    h,
    brush: 2,
    editable,
    same: (a, b) => P.sOf[a] === P.sOf[b],
    get: (i) => st[i]!,
    set: (i, v) => {
      if (cleared) return;
      if (!snapped) {
        if (curHint) clearHint();
        snap();
        snapped = true;
      }
      putSlice(i, v);
      afterEdit(v);
    },
  };
  const local = (ev: PointerEvent): [number, number] => {
    const r = board.getBoundingClientRect();
    return [ev.clientX - r.left - pad, ev.clientY - r.top - pad - g];
  };
  const onDown = (ev: PointerEvent): void => {
    if (cleared || stroke || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    ev.preventDefault();
    env.t = t;
    env.brush = brush;
    const [x, y] = local(ev);
    snapped = false;
    stroke = new Stroke(env, x, y);
    downId = ev.pointerId;
    try {
      board.setPointerCapture(ev.pointerId);
    } catch {
      /* 無視 */
    }
  };
  const onMove = (ev: PointerEvent): void => {
    const d = stroke;
    if (!d || ev.pointerId !== downId || cleared) return;
    const evs = typeof ev.getCoalescedEvents === 'function' ? ev.getCoalescedEvents() : [];
    for (const e2 of evs.length ? evs : [ev]) {
      const [x, y] = local(e2);
      d.move(x, y);
    }
  };
  const onUp = (ev: PointerEvent): void => {
    const d = stroke;
    if (!d || ev.pointerId !== downId) return;
    stroke = null;
    const [x, y] = local(ev);
    const i = cleared ? -1 : d.up(x, y);
    if (i < 0) return;
    if (curHint) clearHint();
    snap();
    putSlice(i, st[i] === brush ? 0 : brush);
    afterEdit(st[i]!);
  };
  const onCancel = (ev: PointerEvent): void => {
    if (stroke && ev.pointerId === downId) stroke = null;
  };

  const restore = (s2: ArrayLike<number>): void => {
    st = Int8Array.from(s2);
    refresh();
    persist();
    if (errs.cells.size || errs.lines.size) setMsg('ルールに合わないところがあるよ（赤いところ）', true);
    else setMsg(baseMsg());
  };
  const undo = (): void => {
    if (cleared) return;
    clearHint();
    if (undoStack.length) restore(undoStack.pop()!);
    else if (stash) {
      const sh = stash;
      undoStack = sh.undo;
      stash = null;
      restore(sh.cur);
    } else return;
    sfx.back();
  };
  const retry = (): void => {
    if (cleared) return;
    clearHint();
    if (st.every((v, i) => v === (P.sOf[i]! >= 0 ? P.lock[P.sOf[i]!]! : 0))) return;
    stash = { cur: Uint8Array.from(st), undo: undoStack };
    undoStack = [];
    sfx.back();
    restore(cellsOf(P, initSv(P)));
  };
  const armHint = (): void => {
    window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => {
      clearHint();
      setMsg(baseMsg());
    }, 12000);
  };
  // 1 段目で 教える 範囲（行・列の 番号）。答えの マスは 言わない
  const rangeText = (hh: Extract<Hint, { kind: 'move' }>): string => {
    if (hh.lines.length) return hh.lines.map((li) => (P.lines[li]!.row ? `${P.lines[li]!.at + 1} 行目` : `${P.lines[li]!.at + 1} 列目`)).join('と ');
    return 'オレンジの輪のあたり';
  };
  // 1 段目の ことば（手筋ごと）。答えの マスは 言わない
  const lookText = (hh: Extract<Hint, { kind: 'move' }>): string => {
    const r0 = rangeText(hh);
    const rg = r0.startsWith('オレンジ') ? r0 : `${r0}（オレンジの数）`;
    switch (hh.rule) {
      case R.GRAV:
        return 'オレンジの輪のおふろの水と空気の並びを見てみよう';
      case R.COUNT:
        return `${rg}の数と水のマスを数えてみよう`;
      case R.FIT:
        return `${rg}にぴったり並ぶ並べ方を考えてみよう`;
      case R.LEVEL:
        return `${rg}の数にあうおふろのたかさを考えてみよう`;
      case R.TOTAL:
        return `${rg}（？）の数は全部の合計から出せるよ`;
      case R.TRY:
        return 'オレンジの輪のマスを水と考えて進めるとどうなるかな';
      case R.CASE:
        return 'オレンジの輪のおふろのたかさを 1 つずつためしてみよう';
      default:
        return `${rg}を見てみよう`;
    }
  };
  const cellName = (i: number): string => `${Math.floor(i / w) + 1} 行 ${(i % w) + 1} 列`;
  const listCells = (a: number[]): string => {
    const first = [...new Set(a.map((i) => P.sOf[i]!))].map((s2) => P.sl[s2]!.cells[0]!);
    return first.length <= 3 ? first.map(cellName).join('・') : `${first.length} か所`;
  };
  // 2 段目 = 答え（みず・くうきの マス）。ヒントの 数には 数えない
  const answerText = (hh: Extract<Hint, { kind: 'move' }>): string => {
    const parts: string[] = [];
    if (hh.water.length) parts.push(`${listCells(hh.water)}は水`);
    if (hh.air.length) parts.push(`${listCells(hh.air)}は空気`);
    return hh.rule < 0 ? hh.text : `${parts.join('、')} ― ${hh.name}`;
  };
  // ヒントは 2 段。1 回目 = 手筋の 名前と 見る 範囲、もう 1 回 おすと 答えの マスと わけ。2 段目は ヒントの 数に 数えない。
  const doHint = (): void => {
    if (cleared) return;
    if (curHint && curHint.kind === 'move' && hintStage === 1) {
      hintStage = 2;
      sfx.hint();
      setMsg(answerText(curHint), true);
      drawHint();
      armHint();
      return;
    }
    clearHint();
    const hh = hintFor(P, st, level.sol, allow);
    if (hh.kind === 'done') return;
    sfx.hint();
    hintsUsed++;
    curHint = hh;
    hintStage = hh.kind === 'move' && hh.rule >= 0 && (hh.cells.length || hh.lines.length) ? 1 : 2;
    if (hh.kind === 'move') setMsg(hintStage === 1 ? `手筋「${hh.name}」― ${lookText(hh)}。もう一度で答え` : answerText(hh), true);
    else setMsg(hh.text, true);
    drawHint();
    persist();
    armHint();
  };

  // もどすを おしつづけると 連続で もどる
  let holdTimer = 0;
  let holdRepeat = false;
  const stopHold = (): void => {
    window.clearTimeout(holdTimer);
    window.clearInterval(holdTimer);
  };
  const onHoldDown = (ev: PointerEvent): void => {
    if (!(ev.target as HTMLElement).closest('.undo-btn') || undoBtn.disabled) return;
    holdRepeat = false;
    stopHold();
    holdTimer = window.setTimeout(() => {
      holdRepeat = true;
      undo();
      holdTimer = window.setInterval(() => {
        if (undoBtn.disabled) stopHold();
        else undo();
      }, 110);
    }, 420);
  };

  const setBrush = (b: 1 | 2): void => {
    brush = b;
    env.brush = b;
    root.querySelectorAll<HTMLElement>('.mode-btn').forEach((e) => e.setAttribute('aria-pressed', String(Number(e.dataset.brush) === b)));
  };
  const onClick = (ev: Event): void => {
    const el = ev.target as HTMLElement;
    if (el.closest('.undo-btn') && holdRepeat) {
      holdRepeat = false;
      return;
    }
    const mb = el.closest<HTMLElement>('.mode-btn');
    if (mb) setBrush(Number(mb.dataset.brush) === 1 ? 1 : 2);
    else if (el.closest('.back-btn')) deps.go({ screen: 'select' });
    else if (el.closest('.help-btn')) openHelpSheet(wi);
    else if (el.closest('.settings-btn')) openSettingsSheet();
    else if (el.closest('.undo-btn')) undo();
    else if (el.closest('.retry-btn')) retry();
    else if (el.closest('.hint-btn')) doHint();
    else if (el.closest('.next-btn') && next) deps.go({ screen: 'play', levelId: next });
    else if (el.closest('.home-btn2')) deps.go({ screen: 'home' });
  };
  const onKey = (ev: KeyboardEvent): void => {
    if (document.querySelector('.overlay:not([hidden]):not(.game-message)') || ev.ctrlKey || ev.metaKey) return;
    if (ev.key === 'z') undo();
    else if (ev.key === 'x') setBrush(brush === 2 ? 1 : 2);
  };

  board.addEventListener('pointerdown', onDown);
  board.addEventListener('pointermove', onMove);
  board.addEventListener('pointerup', onUp);
  board.addEventListener('pointercancel', onCancel);
  root.addEventListener('click', onClick);
  root.addEventListener('pointerdown', onHoldDown);
  root.addEventListener('pointerup', stopHold);
  root.addEventListener('pointercancel', stopHold);
  document.addEventListener('keydown', onKey);
  const ro = new ResizeObserver(() => layout());
  ro.observe(wrap);
  layout();
  errs = errorsOf(P, st);
  refresh();
  setMsg(baseMsg());

  return () => {
    disposed = true;
    stopHold();
    window.clearTimeout(hintTimer);
    window.clearTimeout(noteTimer);
    window.clearTimeout(overlayTimer);
    for (const id of timers) window.clearTimeout(id);
    ro.disconnect();
    document.removeEventListener('keydown', onKey);
    root.removeEventListener('click', onClick);
    root.removeEventListener('pointerdown', onHoldDown);
    root.removeEventListener('pointerup', stopHold);
    root.removeEventListener('pointercancel', stopHold);
  };
}
