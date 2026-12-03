# ねこのおふろ（neko-ofuro）

おふろ（水槽）ごとに水の高さを決めるパズル（Aquarium 系・全 40 面・8 ワールド）。仕様・検証は README.md。全アプリ共通の進め方は C:\claude\CLAUDE.md。

- ヘッダー・シート・ホームは shared-ui（`src/styles/shared/`・`src/ui/shared/` は生成物。直接編集しない）。
- 面は `npm run levels` で作る（ワールドごとに `scripts/build-levels.ts <1-8>` → `scripts/lv-w<n>.tmp.json` に候補、`combine` で 40 面を通して選ぶ。設計図は `scripts/plan.ts`、1 候補の作り方は `scripts/gen.ts`）。環境変数は読まない。パラメータを変えたら `npm test`（audit）を必ず流す。
- 論理は `src/logic.ts`（実装 A: 手筋の推論 + 深さ優先。単位は「おふろ × 行」のスライス）、独立の検算は `scripts/audit.ts`（実装 B: おふろの水位を順に決める全探索）。
- タッチ判定は純粋関数 `src/ui/touch.ts`。測定は `scripts/touch-sim.ts`（純粋）と `scripts/touch-audit.mjs`（ブラウザ）。クリアは `scripts/touch-clear.mjs`。dev サーバーで測るときは、測定中に `src/` を編集しない（HMR で再読み込みされて測定が壊れる）。
- 保存キーの接頭辞は `ofuro:`。公開は `npm run deploy`（gh-pages）。dev ポートは 5433。
- 猫・桶・しゃぼん玉・水滴は ChatGPT で生成した透明 PNG（`assets-src/`）を `npm run art`（`scripts/slice-art.mjs`。ノイズ片を連結成分で消して共通縮尺で切る）で `public/art/*.webp` にしたもの。盤（タイル・水・いわ・くうきのしるし）だけコード製の SVG（`src/ui/art.ts`）。アプリアイコンは `npm run icons`（猫の桶の画像から）。SVG で猫を描き直さない。
- pwa-polish を流すと manifest の maskable アイコンが重複する。流したあと、purpose の無い maskable の行を消す。
