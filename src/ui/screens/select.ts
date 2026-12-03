import { ALL_LEVELS, WORLDS } from '../../levels.ts';
import { worldIcon } from '../art.ts';
import { iconBack } from '../icons.ts';
import { THEMES, applyBg } from '../theme.ts';
import type { Deps } from '../types.ts';

let target = -1;
/** ホームの ワールドの 絵を おしたとき、そこまで スクロールする */
export const setSelectTarget = (wi: number): void => {
  target = wi;
};

export function renderSelect(root: HTMLElement, deps: Deps): () => void {
  const { store } = deps;
  applyBg(null);
  const worlds = WORLDS.map((w, wi) => {
    const th = THEMES[wi]!;
    const done = w.levels.filter((l) => store.isCleared(l.id)).length;
    const starSum = w.levels.reduce((n, l) => n + store.stars(l.id), 0);
    const cards = w.levels
      .map((l) => {
        const open = store.isUnlocked(l.id);
        const stars = store.stars(l.id);
        const num = l.id.split('-')[1];
        // 湯が たまる: ★の かずだけ 水かさが ふえる（0 = からっぽ、★3 = いっぱい）
        const lvl = open ? [0, 46, 72, 100][stars]! : 0;
        return `<button class="level-card${open ? '' : ' locked'}${stars === 3 ? ' perfect' : ''}" type="button" data-level="${l.id}"${open ? '' : ' aria-disabled="true"'} style="--lv:${lvl}%">
            <i class="lv-water"></i>
            <span class="level-num">${num}</span>
            <span class="level-stars"${open && stars > 0 ? '' : ' style="visibility:hidden"'}>${[0, 1, 2].map((i) => `<span class="star${open && i < stars ? ' on' : ''}">★</span>`).join('')}</span>
          </button>`;
      })
      .join('');
    return `<section class="world" id="world-${wi}" style="--w-tile:${th.tiles[0]};--w-tile2:${th.tiles[1]};--w-water:${th.water[1]};--w-water2:${th.water[0]};--w-edge:${th.edge};--w-wood:${th.wood};--w-grout:${th.grout};--w-plate:${th.plate}">
      <h2 class="world-head">
        ${worldIcon(th, done / w.levels.length)}
        <span class="world-name"><small>${w.id}</small>${th.label}<em>${w.name}</em></span>
        <span class="world-stars"><b>${done}</b>/${w.levels.length}<span class="star on">★</span><b>${starSum}</b></span>
      </h2>
      <div class="level-grid">${cards}</div>
    </section>`;
  }).join('');
  root.innerHTML = `
    <div class="app select-screen">
      <header class="header">
        <div class="header-row">
          <div class="header-left"><button class="icon-btn back-btn" type="button" aria-label="もどる">${iconBack()}</button></div>
          <h1 class="title">ステージ</h1>
          <div class="header-actions"></div>
        </div>
        <div class="status-bar"><span class="stat"><span class="stat-label">クリア</span><span class="stat-num">${store.total()}</span><span class="stat-label">/ ${ALL_LEVELS.length}</span></span></div>
      </header>
      <div class="worlds">${worlds}</div>
    </div>`;
  if (target >= 0) {
    const el = root.querySelector<HTMLElement>(`#world-${target}`);
    target = -1;
    el?.scrollIntoView({ block: 'start' });
  }
  const onClick = (ev: Event): void => {
    const t = ev.target as HTMLElement;
    if (t.closest('.back-btn')) deps.go({ screen: 'home' });
    const card = t.closest<HTMLElement>('.level-card');
    if (card && !card.classList.contains('locked')) deps.go({ screen: 'play', levelId: card.dataset.level! });
  };
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
}
