import { ALL_LEVELS, WORLDS } from '../../levels.ts';
import { heroHtml, worldIcon } from '../art.ts';
import { iconGear } from '../icons.ts';
import { openDevSheet, openSettingsSheet } from '../sheets.ts';
import { THEMES, applyBg } from '../theme.ts';
import type { Deps } from '../types.ts';
import { setSelectTarget } from './select.ts';

export function renderHome(root: HTMLElement, deps: Deps): () => void {
  const { store } = deps;
  applyBg(null);
  const draw = (): void => {
    const total = store.total();
    const starSum = ALL_LEVELS.reduce((n, l) => n + store.stars(l.id), 0);
    const chips = WORLDS.map((w, i) => {
      const done = w.levels.filter((l) => store.isCleared(l.id)).length;
      return `<button class="world-chip" type="button" data-world="${i}" aria-label="${w.id} ${w.name}（${done} / ${w.levels.length}）">${worldIcon(THEMES[i]!, done / w.levels.length)}<i class="chip-bar"><b style="width:${(done / w.levels.length) * 100}%"></b></i></button>`;
    }).join('');
    root.innerHTML = `
      <div class="app app-home home-screen">
        <div class="home-top">
          <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
        </div>
        <div class="home">
          <div class="home-hero">${heroHtml()}</div>
          <h1 class="home-title">ねこのおふろ</h1>
          <p class="home-sub">おふろに みずを ためて、ふちの かずに あわせよう</p>
          <div class="home-buttons">
            <button class="home-btn primary resume-btn" type="button">${total > 0 ? 'つづきから' : 'はじめる'}${total > 0 ? `<span class="home-btn-sub">ステージ ${store.firstUncleared()}</span>` : ''}</button>
            <button class="home-btn select-btn" type="button">ステージを えらぶ</button>
          </div>
          <div class="home-worlds" role="group" aria-label="ワールド">${chips}</div>
          <p class="home-stats"><span>クリア <b>${total}</b> / ${ALL_LEVELS.length}</span><span class="star on">★</span><span><b>${starSum}</b> / ${ALL_LEVELS.length * 3}</span></p>
        </div>
        <button class="dev-pill" type="button">テスト用</button>
      </div>`;
  };
  draw();
  const onClick = (ev: Event): void => {
    const t = ev.target as HTMLElement;
    const chip = t.closest<HTMLElement>('.world-chip');
    if (chip) {
      setSelectTarget(Number(chip.dataset.world));
      deps.go({ screen: 'select' });
    } else if (t.closest('.resume-btn')) deps.go({ screen: 'play', levelId: store.firstUncleared() });
    else if (t.closest('.select-btn')) deps.go({ screen: 'select' });
    else if (t.closest('.settings-btn')) openSettingsSheet();
    else if (t.closest('.dev-pill')) openDevSheet(store, draw);
  };
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
}
