// ワールドごとの おふろの 世界。色だけを 差し替える（形・ルールは 共通）。
// 水は 上（あわい）→ 中 → 底（こい）の 3 色。タイルは となりあう おふろが 区別できる 4 色。
export interface Theme {
  key: string;
  label: string; // ワールドの 湯の 名前
  bg: string; // 画面の 地
  tiles: [string, string, string, string];
  grout: string; // タイルの 目地
  wood: string; // おふろの ふち（桶の 木）
  woodHi: string;
  woodLo: string;
  water: [string, string, string];
  edge: string; // 水面の 線
  foam: string; // 水面の 泡の 白
  plate: string; // かずの 帯の うす地
}

export const THEMES: Theme[] = [
  { key: 'hinoki', label: 'ひのきの ゆ', bg: '#f7f3e8', tiles: ['#fcefd0', '#f2dcb0', '#eaf0d2', '#f9dfd0'], grout: '#dccdac', wood: '#8b5e3c', woodHi: '#cfa070', woodLo: '#5e3d25', water: ['#c4eefa', '#88d0ee', '#58b0de'], edge: '#4a9ccb', foam: '#f3fcff', plate: '#f4ecd8' },
  { key: 'sakura', label: 'さくらの ゆ', bg: '#faf1f0', tiles: ['#fde6ee', '#f6d3e2', '#fff0e6', '#ecdcf2'], grout: '#e6c2d1', wood: '#9a5f55', woodHi: '#d9a090', woodLo: '#6a3d37', water: ['#d4ecfa', '#a2d0f2', '#76b0e4'], edge: '#5e98d4', foam: '#fbfdff', plate: '#f8e6ea' },
  { key: 'mori', label: 'もりの ゆ', bg: '#f1f5ea', tiles: ['#e3f2d8', '#d3e8c4', '#eef5d2', '#d6ecdf'], grout: '#b6d1ad', wood: '#6f5a3a', woodHi: '#b69e6c', woodLo: '#463822', water: ['#bff0e6', '#80d6cf', '#4cb8b8'], edge: '#379ea5', foam: '#f1fffb', plate: '#e6f0dc' },
  { key: 'hoshi', label: 'ほしの ゆ', bg: '#f1f0f8', tiles: ['#e4e4f8', '#d3d6f0', '#ebe0f5', '#dbeaf7'], grout: '#babde0', wood: '#5f5278', woodHi: '#a496c8', woodLo: '#3c3250', water: ['#bddcff', '#82aef4', '#5c84dc'], edge: '#4568c6', foam: '#f5f8ff', plate: '#e8e8f5' },
  { key: 'yuzu', label: 'ゆずの ゆ', bg: '#f9f5e4', tiles: ['#fff0bd', '#fbe09a', '#fdf3d8', '#f8e6c0'], grout: '#e4cd84', wood: '#8d6228', woodHi: '#d6a85a', woodLo: '#5e3f16', water: ['#c6f1ee', '#86dce0', '#56c0d2'], edge: '#3aa4b8', foam: '#f4fffe', plate: '#f8efcc' },
  { key: 'shuwa', label: 'しゅわしゅわの ゆ', bg: '#eef6f8', tiles: ['#dff1f5', '#cfe8ee', '#e6f3ee', '#d8e6f4'], grout: '#aed0d8', wood: '#58666b', woodHi: '#a2b8bf', woodLo: '#364347', water: ['#dcf7ff', '#a2e4f8', '#6ccbee'], edge: '#4cb2dc', foam: '#ffffff', plate: '#dcecf0' },
  { key: 'yuyake', label: 'ゆうやけの ゆ', bg: '#faf0e6', tiles: ['#ffe3cc', '#fbd0b0', '#fff0dc', '#f8d8d4'], grout: '#e6b698', wood: '#8a4e36', woodHi: '#d4906c', woodLo: '#5a3020', water: ['#c6e8f8', '#8ec8ec', '#68a6de'], edge: '#5088c6', foam: '#fbfeff', plate: '#f8e4d2' },
  { key: 'iwa', label: 'いわの ゆ', bg: '#f1f0ec', tiles: ['#e6e4de', '#d3dade', '#efe9dc', '#dcd3c8'], grout: '#b9b5a8', wood: '#5d5448', woodHi: '#a09585', woodLo: '#3a342b', water: ['#c8f2ea', '#92ddd2', '#62c4bc'], edge: '#46a8a5', foam: '#f5fffd', plate: '#e4e2da' },
];

export const themeOf = (wi: number): Theme => THEMES[Math.max(0, Math.min(THEMES.length - 1, wi))]!;

/** 画面の 地の 色を ワールドに あわせる（ホームは 既定へ もどす） */
export function applyBg(color: string | null): void {
  const r = document.documentElement.style;
  if (color) r.setProperty('--bg', color);
  else r.removeProperty('--bg');
}
