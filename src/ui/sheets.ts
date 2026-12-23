// 遊びかた・設定・開発者メニュー。素の DOM で、開くときに作って body に足し、閉じるときに外す。
import { animate } from 'motion';
import { demoSvg, pieceSvg } from './art.ts';
import { isBgmOn, isOn, setBgmOn, setOn, sfx } from './sfx.ts';
import { themeOf } from './theme.ts';
import type { Progress } from './storage.ts';

function openSheet(body: string, wire?: (root: HTMLElement, close: () => void) => void): void {
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  overlay.innerHTML = `<div class="sheet">${body}</div>`;
  document.body.appendChild(overlay);
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const card = overlay.firstElementChild as HTMLElement;
  // 出方は にゃんどくと 同じ バネ（stiffness 420 / damping 28）。背景は 0.2s
  if (!calm) {
    animate(overlay, { opacity: [0, 1] }, { duration: 0.2 });
    animate(card, { scale: [0.92, 1], y: [18, 0] }, { type: 'spring', stiffness: 420, damping: 28 });
  }
  let closing = false;
  const close = (): void => {
    if (closing) return;
    closing = true;
    document.removeEventListener('keydown', onKey);
    sfx.ui();
    // 閉じる 途中で 下の ボタンを 押させない（クリアを 吸う）
    overlay.style.pointerEvents = 'none';
    if (calm) overlay.remove();
    else animate(overlay, { opacity: [1, 0] }, { duration: 0.14 }).finished.then(() => overlay.remove());
  };
  const onKey = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape') close();
  };
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    if (t === overlay || t.closest('.sheet-close')) close();
  });
  wire?.(overlay, close);
}

export function openHelpSheet(wi = 0): void {
  const th = themeOf(wi);
  const cell = (svg: string, name: string, how: string): string => `<div class="lg-cell"><span class="lg-pic">${svg}</span><span class="lg-name">${name}</span><span class="lg-how">${how}</span></div>`;
  const items = [cell(pieceSvg('clue', 'lg-svg', th), '数', '水の数'), cell(pieceSvg('water', 'lg-svg', th), '水', 'タップ'), cell(pieceSvg('air', 'lg-svg', th), '空気', '印')];
  if (wi >= 3) items.push(cell(pieceSvg('fixed', 'lg-svg', th), '最初', '動かない'));
  if (wi >= 4) items.push(cell(pieceSvg('hidden', 'lg-svg', th), '？', '合計で'));
  if (wi >= 7) items.push(cell(pieceSvg('rock', 'lg-svg', th), '岩', '数に入らない'));
  const cols = items.length > 3 ? 3 : items.length;
  openSheet(
    `<h2 class="sheet-title">遊び方</h2>
     <ul class="help-list">
       <li>太い線で囲まれた一つ一つが、おふろです。</li>
       <li>おふろの水は下からたまり、同じ行のマスは同じ高さになります。</li>
       <li>猫の数字は、その行・列にある水のマスの数です。</li>
       <li>数字が全部そろったらクリアです。</li>
     </ul>
     <div class="lg-grid" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${items.join('')}</div>
     <h3 class="help-sub">操作</h3>
     <ul class="help-list"><li>「水」か「空気」を選んでマスをタップ。なぞるとまとめて置けます。</li><li>水を置くと、同じおふろのその下にも水が入ります。空気はその上まで入ります。</li></ul>
     <button class="sheet-btn sheet-close" type="button">閉じる</button>`,
  );
}

export function openSettingsSheet(): void {
  openSheet(
    `<h2 class="sheet-title">設定</h2>
     <div class="sheet-row static">
       <span>効果音</span>
       <button class="switch mute-toggle" type="button" role="switch" aria-checked="${isOn()}" aria-label="効果音の入切"></button>
     </div>
     <div class="sheet-row static">
       <span>BGM</span>
       <button class="switch bgm-toggle" type="button" role="switch" aria-checked="${isBgmOn()}" aria-label="BGM の入切"></button>
     </div>
     <button class="sheet-btn sheet-close" type="button">閉じる</button>`,
    (root) => {
      const t = root.querySelector<HTMLButtonElement>('.mute-toggle')!;
      t.addEventListener('click', () => {
        const next = !isOn();
        setOn(next);
        t.setAttribute('aria-checked', String(next));
      });
      const b = root.querySelector<HTMLButtonElement>('.bgm-toggle')!;
      b.addEventListener('click', () => {
        const nb = !isBgmOn();
        setBgmOn(nb);
        b.setAttribute('aria-checked', String(nb));
      });
    },
  );
}

export function openDevSheet(store: Progress, refresh: () => void): void {
  openSheet(
    `<h2 class="sheet-title">テストツール</h2>
     <p class="dev-note">本番では使わない、動作確認用のボタンです。</p>
     <button class="sheet-row unlock-all" type="button">全ステージ開放</button>
     <button class="sheet-row danger clear-all" type="button">記録を全部消す</button>
     <p class="dev-status"></p>
     <button class="sheet-link sheet-close" type="button">閉じる</button>`,
    (root) => {
      const status = root.querySelector<HTMLElement>('.dev-status')!;
      root.querySelector('.unlock-all')!.addEventListener('click', () => {
        store.unlockAll();
        status.textContent = '全ステージを開放しました。';
        refresh();
      });
      root.querySelector('.clear-all')!.addEventListener('click', () => {
        if (!window.confirm('記録を全部消しますか？')) return;
        store.clear();
        status.textContent = '記録を消しました。';
        refresh();
      });
    },
  );
}
