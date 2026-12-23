# ねこのおふろ（neko-ofuro） + Claude Code Game Studios

このリポジトリはゲーム本体に [Claude Code Game Studios](https://github.com/Donchitos/Claude-Code-Game-Studios) 1.3.0 を直接入れてある（2026-12-22）。**ゲームの決まり（先頭の節）が Game Studios の一般論より優先**。元の README・LICENSE・CHANGELOG は `.claude/ccgs-template/`。

## このゲームの決まり

おふろ（水槽）ごとに水の高さを決めるパズル（Aquarium 系・全 40 面・8 ワールド）。仕様・検証は README.md。全アプリ共通の進め方は C:\claude\CLAUDE.md。

- ヘッダー・シート・ホームは shared-ui（`src/styles/shared/`・`src/ui/shared/` は生成物。直接編集しない）。
- 面は `npm run levels` で作る（ワールドごとに `scripts/build-levels.ts <1-8>` → `scripts/lv-w<n>.tmp.json` に候補、`combine` で 40 面を通して選ぶ。設計図は `scripts/plan.ts`、1 候補の作り方は `scripts/gen.ts`）。環境変数は読まない。パラメータを変えたら `npm test`（audit）を必ず流す。
- 論理は `src/logic.ts`（実装 A: 手筋の推論 + 深さ優先。単位は「おふろ × 行」のスライス）、独立の検算は `scripts/audit.ts`（実装 B: おふろの水位を順に決める全探索）。
- タッチ判定は純粋関数 `src/ui/touch.ts`。測定は `scripts/touch-sim.ts`（純粋）と `scripts/touch-audit.mjs`（ブラウザ）。クリアは `scripts/touch-clear.mjs`。dev サーバーで測るときは、測定中に `src/` を編集しない（HMR で再読み込みされて測定が壊れる）。
- 保存キーの接頭辞は `ofuro:`。公開は `npm run deploy`（gh-pages）。dev ポートは 5433。
- 猫・桶・しゃぼん玉・水滴は ChatGPT で生成した透明 PNG（`assets-src/`）を `npm run art`（`scripts/slice-art.mjs`。ノイズ片を連結成分で消して共通縮尺で切る）で `public/art/*.webp` にしたもの。水（お湯の地 `water-body`・水面の帯 `water-top`）も ChatGPT 製で、`node scripts/water-art.mjs` が明るさだけの灰色の WebP にし、ゲーム中はワールドごとのフィルター（`wf0〜7`）で水の色に塗る。盤のタイル・くうきのしるしだけコード製の SVG（`src/ui/art.ts`）。
- 水を置くと同じおふろのその下も水、空気はその上も空気、水を消すとその上の水も消える（`game.ts` の `putSlice`。ユーザー指定 2026-12-23）。アプリアイコンは `npm run icons`（猫の桶の画像から）。SVG で猫を描き直さない。
- pwa-polish を流すと manifest の maskable アイコンが重複する。流したあと、purpose の無い maskable の行を消す。

---

# Claude Code Game Studios -- Game Studio Agent Architecture

Indie game development managed through 49 coordinated Claude Code subagents.
Each agent owns a specific domain, enforcing separation of concerns and quality.

## Technology Stack

- **Engine**: Web (Vite 7.3.8; ライブラリなし — DOM + SVG)
- **Language**: TypeScript
- **Version Control**: Git with trunk-based development
- **Build System**: Vite — `npm run build`（このリポジトリのスクリプト。1 ファイル版はない）
- **Asset Pipeline**: ChatGPT 製の透明 PNG（`assets-src/`、git 管理外）→ `npm run art`（`scripts/slice-art.mjs`）→ `public/art/*.webp`

> **Note**: Engine-specialist agents exist for Godot, Unity, and Unreal with
> dedicated sub-specialists. Use the set matching your engine.

## Project Structure

@.claude/docs/directory-structure.md

## Engine Version Reference

@docs/engine-reference/web/VERSION.md


## Technical Preferences

`project.yaml` at the repo root is the primary config store — engine, specialists,
naming, platform, performance, modes. Skills resolve it via `resolve_config`
(see `.claude/docs/config-resolution.md`).

`.claude/docs/technical-preferences.md` is the **legacy fallback**, read on demand
when a key is absent from `project.yaml`. It is not imported here: before
`/setup-engine` runs it is almost entirely `[TO BE CONFIGURED]` placeholders, and
after it runs `project.yaml` holds the real values.

## Coordination Rules

@.claude/docs/coordination-rules.md

## Collaboration Protocol

**User-driven collaboration, not autonomous execution.**
Every task follows: **Question -> Options -> Decision -> Draft -> Approval**

- Agents MUST ask "May I write this to [filepath]?" before using Write/Edit tools
  (exempt: `active.md` appends, agent memory, a subagent's new file at the path
  its orchestrating skill named; see `.claude/rules/agent-memory.md`)
- Agents MUST show drafts or summaries before requesting approval
- Multi-file changes require explicit approval for the full changeset
- No commits without user instruction
- A skipped or dismissed question is not an answer: act on nothing, re-ask in
  plain text and wait
- Started outside this file's folder? Warn first: hooks, deny rules and the
  ask-first mode load only when Claude Code starts here

See `docs/COLLABORATIVE-DESIGN-PRINCIPLE.md` for full protocol and examples.

> **First session?** Say "make me a game" (`/prototype`), or run `/start` to begin
> the guided onboarding flow.

## Coding Standards

@.claude/docs/coding-standards.md

## Context Management

Read `.claude/docs/context-management.md` on demand — it is a reference, not
session context. Two of its conventions are load-bearing and cited by name
elsewhere in the repo, so they are restated here rather than lost:

- **`production/session-state/active.md` is the session checkpoint.** The file is
  the memory, not the conversation. Read it first after any compaction, crash, or
  `/clear`.
- **Helpers in `.claude/scripts/` emit observations, never verdicts.** A script
  that scores or judges will eventually contradict a mode or override it cannot
  see. (Cited by `artifact-check.sh` and `adr-dep-graph.sh`.)
