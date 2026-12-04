import { ALL_LEVELS } from '../../levels.ts';
import { iconBack } from '../icons.ts';
import { renderStageScreen } from '../shared/stage-list.ts';
import { applyBg } from '../theme.ts';
import type { Deps } from '../types.ts';

/** ステージ選択はにゃんどく型の 1 列リスト（共通部品）。ワールドの概念は使わない。 */
export function renderSelect(root: HTMLElement, deps: Deps): () => void {
  const { store } = deps;
  applyBg(null);
  return renderStageScreen(root, {
    backIcon: iconBack(),
    items: ALL_LEVELS.map((l) => ({
      id: l.id,
      no: ALL_LEVELS.indexOf(l) + 1,
      open: store.isUnlocked(l.id),
      cleared: store.isCleared(l.id),
    })),
    onBack: () => deps.go({ screen: 'home' }),
    onPick: (id) => deps.go({ screen: 'play', levelId: id }),
  });
}
