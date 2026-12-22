import './styles/base.css';
import './styles/game.css';
import './styles/menu.css';
import { installDefs } from './ui/art.ts';
import { Router } from './ui/router.ts';
import { sfx, warmUp } from './ui/sfx.ts';
import { Progress } from './ui/storage.ts';
import { renderGame } from './ui/screens/game.ts';
import { renderHome } from './ui/screens/home.ts';
import { renderSelect } from './ui/screens/select.ts';

installDefs();
const app = document.querySelector<HTMLElement>('#app')!;
// 画面の ボタンは どこでも ちいさな 音と 触覚（盤の タップは game.ts が 水の 音を 鳴らす）
document.addEventListener('click', (ev) => {
  if ((ev.target as HTMLElement).closest('.home-btn, .icon-btn, .tool, .level-card:not(.locked), .mode-btn, .sheet-btn, .sheet-row')) sfx.ui();
});
document.addEventListener('pointerdown', () => warmUp(), { once: true, capture: true });
const store = new Progress();
const router = new Router();
let cleanup: (() => void) | null = null;
const go = (r: Parameters<Router['go']>[0]): void => router.go(r);

router.onChange((route) => {
  cleanup?.();
  cleanup = null;
  window.scrollTo(0, 0);
  const deps = { store, go };
  if (route.screen === 'home') cleanup = renderHome(app, deps);
  else if (route.screen === 'select') cleanup = renderSelect(app, deps);
  else cleanup = renderGame(app, route.levelId, deps);
});
router.start();
