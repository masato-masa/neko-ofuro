// ステージ選択（にゃんどくの LevelSheet と同じ形。2026-12-05 ユーザー指定）。
// ワールド区切り・格子・★は使わない。解放済みの面だけを 1 列に並べる（大きい番号が上、1 が下）。
// 過去の面を遊べるのは「念のための機能」なので作り込まない。
// 出どころは C:\claude\shared-ui\stage-list.ts。直接編集しない（sync.mjs が配る）。

export interface StageItem {
  /** ゲーム側の面 ID。クリックで onPick に渡す。 */
  id: string;
  /** 行に出す番号。 */
  no: number | string;
  /** 遊べるか。false の面は出さない。 */
  open: boolean;
  cleared: boolean;
}

export interface StageScreenOptions {
  title?: string;
  /** 戻るボタンの中身（各ゲームの iconBack()）。 */
  backIcon: string;
  items: StageItem[];
  /** 最初に見える位置にする面。無ければ最初の未クリア。 */
  currentId?: string;
  onBack: () => void;
  onPick: (id: string) => void;
}

const PAW =
  '<svg class="stage-paw" viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="16.2" rx="5.6" ry="4.6"/><ellipse cx="5.2" cy="10.4" rx="2.3" ry="3"/><ellipse cx="9.6" cy="5.6" rx="2.3" ry="3"/><ellipse cx="14.4" cy="5.6" rx="2.3" ry="3"/><ellipse cx="18.8" cy="10.4" rx="2.3" ry="3"/></svg>';

/** ステージ選択画面を root に描く。戻り値は後片付け。 */
export function renderStageScreen(root: HTMLElement, o: StageScreenOptions): () => void {
  const open = o.items.filter((i) => i.open);
  const current = o.currentId ?? open.find((i) => !i.cleared)?.id ?? open[open.length - 1]?.id;
  const rows = [...open]
    .reverse()
    .map(
      (i) =>
        `<button type="button" class="sheet-row stage-row" data-stage="${i.id}" data-current="${i.id === current}" data-cleared="${i.cleared}"><span class="stage-no">${i.no}</span>${i.cleared ? PAW : ''}</button>`,
    )
    .join('');
  root.innerHTML = `
    <div class="app select-screen">
      <header class="header">
        <div class="header-row">
          <div class="header-left"><button class="icon-btn back-btn" type="button" aria-label="もどる">${o.backIcon}</button></div>
          <h1 class="title">${o.title ?? 'ステージ'}</h1>
          <div class="header-actions"></div>
        </div>
        <div class="status-bar"><span class="stat"><span class="stat-label">クリア</span><span class="stat-num">${o.items.filter((i) => i.cleared).length}</span><span class="stat-label">/ ${o.items.length}</span></span></div>
      </header>
      <div class="stage-list">${rows}</div>
    </div>`;
  root.querySelector('[data-current="true"]')?.scrollIntoView({ block: 'center' });
  const onClick = (ev: Event): void => {
    const t = ev.target as HTMLElement;
    if (t.closest('.back-btn')) return o.onBack();
    const row = t.closest<HTMLElement>('.stage-row');
    if (row) o.onPick(row.dataset.stage!);
  };
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
}
