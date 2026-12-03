// 遊びかた・設定・開発者メニュー。素の DOM で、開くときに作って body に足し、閉じるときに外す。
import { animate } from 'motion';
import { demoSvg, pieceSvg } from './art.ts';
import { isOn, setOn, sfx } from './sfx.ts';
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
  const items = [cell(pieceSvg('clue', 'lg-svg', th), 'かず', 'みずの かず'), cell(pieceSvg('water', 'lg-svg', th), 'みず', 'タップ'), cell(pieceSvg('air', 'lg-svg', th), 'くうき', 'しるし')];
  if (wi >= 3) items.push(cell(pieceSvg('fixed', 'lg-svg', th), 'はじめ', 'うごかない'));
  if (wi >= 4) items.push(cell(pieceSvg('hidden', 'lg-svg', th), '？', 'ごうけいで'));
  if (wi >= 7) items.push(cell(pieceSvg('rock', 'lg-svg', th), 'いわ', 'かずに 入らない'));
  const cols = items.length > 3 ? 3 : items.length;
  openSheet(
    `<h2 class="sheet-title">遊びかた</h2>
     <ul class="help-list">
       <li>太い 線の <b>おふろ</b> に 水を 入れる。水の たかさは おふろごとに <b>1 つ</b>（同じ 行は いっしょ）</li>
       <li>水は <b>したから</b>。水の マスの <b>した</b>は 水</li>
       <li><b>猫の かず</b> ＝ その 行・列の 水の マスの かず</li>
       <li><b>タップ</b>で 水、<b>くうき</b>は しるし。<b>なぞる</b>と まとめて</li>
     </ul>
     ${demoSvg(th)}
     <div class="lg-grid${items.length > 3 ? ' lg-many' : ''}" style="grid-template-columns:repeat(${cols}, minmax(0, 1fr))">${items.join('')}</div>
     <button class="sheet-btn sheet-close" type="button">とじる</button>`,
  );
}

export function openSettingsSheet(): void {
  openSheet(
    `<h2 class="sheet-title">設定</h2>
     <div class="sheet-row static">
       <span>効果音</span>
       <button class="switch mute-toggle" type="button" role="switch" aria-checked="${isOn()}" aria-label="効果音の入切"></button>
     </div>
     <button class="sheet-btn sheet-close" type="button">とじる</button>`,
    (root) => {
      const t = root.querySelector<HTMLButtonElement>('.mute-toggle')!;
      t.addEventListener('click', () => {
        const next = !isOn();
        setOn(next);
        t.setAttribute('aria-checked', String(next));
      });
    },
  );
}

export function openDevSheet(store: Progress, refresh: () => void): void {
  openSheet(
    `<h2 class="sheet-title">テストツール</h2>
     <p class="dev-note">本番では使わない、動作確認用のボタンです。</p>
     <button class="sheet-row unlock-all" type="button">全ステージ開放</button>
     <button class="sheet-row danger clear-all" type="button">きろくを ぜんぶ けす</button>
     <p class="dev-status"></p>
     <button class="sheet-link sheet-close" type="button">とじる</button>`,
    (root) => {
      const status = root.querySelector<HTMLElement>('.dev-status')!;
      root.querySelector('.unlock-all')!.addEventListener('click', () => {
        store.unlockAll();
        status.textContent = '全ステージを開放しました。';
        refresh();
      });
      root.querySelector('.clear-all')!.addEventListener('click', () => {
        if (!window.confirm('きろくを ぜんぶ けしますか？')) return;
        store.clear();
        status.textContent = 'きろくを消しました。';
        refresh();
      });
    },
  );
}
