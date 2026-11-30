import { getLevel, nextLevelId, worldIndexOf } from '../../levels.ts';
import { R, cellsOf, doneLines, errorsOf, hintFor, initSv, isSolved, levelAllow, lineProgress, puzOf, svOf, tipFor, type Errs, type Hint } from '../../logic.ts';
import { EDGE, STAGE, TILE, bubbleCell, clueCat, rockCell, waterCell } from '../art.ts';
import { iconBack, iconGear, iconHelp, iconHint, iconReset, iconUndo } from '../icons.ts';
import { openHelpSheet, openSettingsSheet } from '../sheets.ts';
import { sfx } from '../sfx.ts';
import { Stroke, type Env } from '../touch.ts';
import type { Deps } from '../types.ts';

const stars = (n: number): string => [0, 1, 2].map((i) => `<span class="star${i < n ? ' on' : ''}">★</span>`).join('');
const reduced = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const MAX_T = 64; // 1 マスの最大（px）
const MIN_T = 22;
const PAD = 3; // 盤の ふちの 余白（px）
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
          <div class="header-left"><button class="icon-btn back-btn" type="button" aria-label="もどる">${iconBack()}</button></div>
          <h1 class="title">ステージ ${level.id}</h1>
          <div class="header-actions">
            <button class="icon-btn help-btn" type="button" aria-label="遊びかた">${iconHelp()}</button>
            <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
          </div>
        </div>
        <div class="status-bar"><span class="stat prog" aria-label="かずの ようす"></span></div>
      </header>
      <div class="board-wrap"><div class="stage"><svg class="board" xmlns="${SVGNS}" role="img" aria-label="盤。おふろの マスを タップして みずを おく。なぞると まとめて おける"></svg></div><p class="msg" aria-live="polite"></p></div>
      <p class="sr-only" aria-live="polite"></p>
      <footer class="footer tools">
        <div class="mode" role="group" aria-label="おく もの">
          <button class="mode-btn" type="button" data-brush="2" aria-pressed="true">みず</button>
          <button class="mode-btn" type="button" data-brush="1" aria-pressed="false">くうき</button>
        </div>
        <button class="tool undo-btn" type="button" aria-label="ひとつもどす" disabled>${iconUndo()}</button>
        <button class="tool retry-btn" type="button" aria-label="やりなおし">${iconReset()}</button>
        <button class="tool hint-btn" type="button" aria-label="ヒント">${iconHint()}</button>
      </footer>
      <div class="overlay game-message" hidden>
        <div class="sheet message-card">
          <p class="message-title">ぜんぶ できあがった！</p>
          <p class="message-stars"></p>
          <p class="message-sub"></p>
          <div class="message-buttons">
            <button class="sheet-btn next-btn" type="button">つぎへ</button>
            <button class="sheet-btn quiet again-btn" type="button">もういちど</button>
            <button class="sheet-btn quiet select-btn" type="button">ステージへ</button>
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
  const gBg = mk('g', { class: 'l-bg' }, board);
  const gPud = mk('g', { class: 'l-pud', 'pointer-events': 'none' }, board);
  const gMark = mk('g', { class: 'l-mark', 'pointer-events': 'none' }, board);
  const gLine = mk('g', { class: 'l-line', 'pointer-events': 'none' }, board);
  const gCat = mk('g', { class: 'l-cat', 'pointer-events': 'none' }, board);
  const gErr = mk('g', { class: 'l-err', 'pointer-events': 'none' }, board);
  const gHint = mk('g', { class: 'l-hint', 'pointer-events': 'none' }, board);
  const ox = (i: number): number => PAD + (i % w) * t;
  const oy = (i: number): number => PAD + g + Math.floor(i / w) * t;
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
      out[r] = c % TILE.length;
    }
    return out;
  })();
  const editable = (i: number): boolean => !cleared && P.sOf[i]! >= 0 && !P.lock[P.sOf[i]!];
  const putSlice = (i: number, v: number): void => {
    for (const c of P.sl[P.sOf[i]!]!.cells) st[c] = v;
  };

  // ---- 描く ----
  const drawFloor = (): void => {
    gBg.replaceChildren();
    gLine.replaceChildren();
    const W = w * t + g + PAD * 2;
    const H = h * t + g + PAD * 2;
    mk('rect', { x: 0, y: 0, width: W, height: H, rx: 12, fill: STAGE }, gBg);
    for (let i = 0; i < P.N; i++) {
      if (rc(i) < 0) {
        mk('rect', { x: ox(i), y: oy(i), width: t, height: t, fill: '#e4ddd0', 'data-role': 'rock', 'data-cell': i }, gBg);
        const rk = mk('g', { transform: `translate(${ox(i)} ${oy(i)})`, 'data-role': 'rockart', 'data-cell': i }, gBg);
        rk.innerHTML = rockCell(t);
      } else mk('rect', { x: ox(i), y: oy(i), width: t, height: t, fill: TILE[tint[rc(i)]!]!, 'data-role': 'cell', 'data-cell': i }, gBg);
    }
    let d = '';
    for (let i = 0; i < P.N; i++) {
      const r = Math.floor(i / w);
      const c = i % w;
      if (rc(i) < 0) continue;
      if (c < w - 1 && rc(i) === rc(i + 1)) d += `M${ox(i) + t} ${oy(i)}v${t}`;
      if (r < h - 1 && rc(i) === rc(i + w)) d += `M${ox(i)} ${oy(i) + t}h${t}`;
    }
    mk('path', { d, stroke: '#00000014', 'stroke-width': 1, fill: 'none' }, gLine);
    let e = '';
    for (let i = 0; i < P.N; i++) {
      const r = Math.floor(i / w);
      const c = i % w;
      if (c < w - 1 && rc(i) !== rc(i + 1)) e += `M${ox(i) + t} ${oy(i)}v${t}`;
      if (r < h - 1 && rc(i) !== rc(i + w)) e += `M${ox(i)} ${oy(i) + t}h${t}`;
    }
    const sw = Math.max(2, t * 0.085);
    mk('path', { d: e, stroke: EDGE, 'stroke-width': sw, 'stroke-linecap': 'round', fill: 'none' }, gLine);
    mk('rect', { x: PAD, y: PAD + g, width: w * t, height: h * t, rx: 4, fill: 'none', stroke: EDGE, 'stroke-width': sw * 1.15 }, gLine);
  };
  const drawMarks = (): void => {
    gMark.replaceChildren();
    for (let i = 0; i < P.N; i++) {
      if (st[i] !== 1) continue;
      const bad = errs.cells.has(i);
      const fixed = P.lock[P.sOf[i]!] === 1;
      const e = mk('g', { transform: `translate(${ox(i)} ${oy(i)})`, 'data-role': 'dry', 'data-cell': i }, gMark);
      if (bad) e.innerHTML = `<rect x="1.5" y="1.5" width="${t - 3}" height="${t - 3}" rx="${rad()}" fill="#e5484d" fill-opacity="0.14" stroke="#d12f3a" stroke-width="2" />`;
      e.innerHTML += bubbleCell(t, fixed ? '#8f7d58' : '#b7a47e', bad, fixed);
    }
  };
  const drawWater = (): void => {
    gPud.replaceChildren();
    for (let i = 0; i < P.N; i++) {
      if (st[i] !== 2) continue;
      const up = i >= w && rc(i - w) === rc(i) && st[i - w] === 2;
      const grp = mk('g', { transform: `translate(${ox(i)} ${oy(i)})`, 'data-role': 'puddle', 'data-cell': i }, gPud);
      grp.innerHTML = `<g class="pc-in">${waterCell(t, !up, errs.cells.has(i), P.lock[P.sOf[i]!] === 2)}</g>`;
    }
  };
  const hintLines = (): Set<number> => (curHint && curHint.kind === 'move' ? new Set(curHint.lines) : new Set());
  const drawCats = (): void => {
    gCat.replaceChildren();
    const done = doneLines(P, st);
    const hl = hintLines();
    P.lines.forEach((line, li) => {
      const x = line.row ? PAD + w * t : PAD + line.at * t;
      const y = line.row ? PAD + g + line.at * t : PAD;
      const state = errs.lines.has(li) ? 'over' : done.has(li) ? 'done' : hl.has(li) ? 'hint' : 'normal';
      const gg = mk('g', { transform: `translate(${x} ${y}) `, 'data-role': 'clue', 'data-line': li }, gCat);
      // 帯の 大きさに あわせて 猫を 描く（行 = 右の 帯 g × t、列 = 上の 帯 t × g）
      const sz = Math.min(t, g);
      const dx = line.row ? (g - sz) / 2 : (t - sz) / 2;
      const dy = line.row ? (t - sz) / 2 : (g - sz) / 2;
      gg.innerHTML = `<g transform="translate(${dx} ${dy})">${clueCat(sz, line.clue < 0 ? '?' : String(line.clue), li, state)}</g>`;
    });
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
    progEl.innerHTML = `<span class="stat-label">そろった かず</span><b class="stat-num">${pr.done}</b><span class="stat-label">/ ${pr.all}</span>`;
  };
  const layout = (): void => {
    const aw = wrap.clientWidth - 2 - PAD * 2;
    const ah = wrap.clientHeight - msgEl.offsetHeight - 6 - PAD * 2;
    t = Math.max(MIN_T, Math.min(MAX_T, Math.floor(Math.min(aw / (w + GUT), ah / (h + GUT)))));
    g = Math.round(t * GUT);
    const W = w * t + g + PAD * 2;
    const H = h * t + g + PAD * 2;
    stage.style.width = `${W}px`;
    stage.style.height = `${H}px`;
    board.setAttribute('width', String(W));
    board.setAttribute('height', String(H));
    board.setAttribute('viewBox', `0 0 ${W} ${H}`);
    board.dataset.t = String(t);
    board.dataset.w = String(w);
    board.dataset.h = String(h);
    board.dataset.gx = String(PAD);
    board.dataset.gy = String(PAD + g);
    drawFloor();
    redraw();
  };
  const redraw = (): void => {
    drawWater();
    drawMarks();
    drawErrors();
    drawHint();
    drawProg();
  };

  // ---- 表示 ----
  const baseMsg = (): string => tipFor(wi, li, level.use);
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
  const win = (): void => {
    cleared = true;
    clearHint();
    window.clearTimeout(noteTimer);
    setMsg('');
    const stn = deps.store.record(level.id, hintsUsed);
    refresh();
    board.classList.add('solved');
    root.classList.add('is-cleared');
    let k = 0;
    for (const grp of Array.from(gPud.querySelectorAll<SVGGElement>('.pc-in'))) {
      grp.classList.add('win');
      grp.style.setProperty('--wd', `${(k++ % 8) * 60 + 300}ms`);
    }
    later(() => sfx.clear(), noMotion ? 0 : 400);
    if (!noMotion) {
      for (let i = 0; i < 14; i++) {
        const sp = document.createElement('i');
        sp.className = 'spark';
        sp.style.left = `${6 + Math.random() * 88}%`;
        sp.style.top = `${6 + Math.random() * 88}%`;
        sp.style.animationDelay = `${0.4 + Math.random() * 0.5}s`;
        sp.textContent = '✦';
        stage.appendChild(sp);
      }
    }
    srEl.textContent = 'ぜんぶ できあがったよ';
    overlayTimer = window.setTimeout(() => {
      if (disposed) return;
      q('.message-stars').innerHTML = stars(stn);
      q('.message-sub').textContent = hintsUsed ? `ヒント ${hintsUsed} 回` : 'ヒントなし';
      q('.game-message').hidden = false;
    }, noMotion ? 300 : 1400);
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
        setMsg('ルールに あわない ところが あるよ（赤い ところ）', true);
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
    return [ev.clientX - r.left - PAD, ev.clientY - r.top - PAD - g];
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
    if (errs.cells.size || errs.lines.size) setMsg('ルールに あわない ところが あるよ（赤い ところ）', true);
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
    return 'だいだいの わの あたり';
  };
  // 1 段目の ことば（手筋ごと）。答えの マスは 言わない
  const lookText = (hh: Extract<Hint, { kind: 'move' }>): string => {
    const r0 = rangeText(hh);
    const rg = r0.startsWith('だいだい') ? r0 : `${r0}（だいだいの かず）`;
    switch (hh.rule) {
      case R.GRAV:
        return 'だいだいの わの おふろの みずと くうきの ならびを 見てみよう';
      case R.COUNT:
        return `${rg}の かずと みずの マスを 数えてみよう`;
      case R.FIT:
        return `${rg}に ぴったり ならぶ ならべかたを 考えてみよう`;
      case R.LEVEL:
        return `${rg}の かずに あう おふろの たかさを 考えてみよう`;
      case R.TOTAL:
        return `${rg}（？）の かずは ぜんぶの ごうけいから 出せるよ`;
      case R.TRY:
        return 'だいだいの わの マスを みずと かんがえて 進めると どうなるかな';
      case R.CASE:
        return 'だいだいの わの おふろの たかさを 1 つずつ ためしてみよう';
      default:
        return `${rg}を 見てみよう`;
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
    if (hh.water.length) parts.push(`${listCells(hh.water)}は みず`);
    if (hh.air.length) parts.push(`${listCells(hh.air)}は くうき`);
    return hh.rule < 0 ? hh.text : `${parts.join('、')} ― ${hh.name}`;
  };
  // ヒントは 2 段。1 回目 = 手筋の 名前と 見る 範囲、もう 1 回 おすと 答えの マスと わけ。2 段目は ヒントの 数に 数えない（★に ひびかない）。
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
    if (hh.kind === 'move') setMsg(hintStage === 1 ? `手筋「${hh.name}」― ${lookText(hh)}。もう 一度で 答え（★は そのまま）` : answerText(hh), true);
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
    else if (el.closest('.again-btn')) deps.go({ screen: 'play', levelId: level.id });
    else if (el.closest('.select-btn')) deps.go({ screen: 'select' });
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
