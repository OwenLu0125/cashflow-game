# AGENTS.md

Cashflow Quest 團隊協作規則。本檔由製作人維護。

## 團隊角色

- **現金流遊戲（製作人）**：產品決策、任務協調、最終整合與合併。負責 `AGENTS.md`、`PLAN.md`、`docs/ARCHITECTURE.md`、`docs/DECISIONS.md`。
- **設計 Agent**：遊戲規則、美術方向、遊戲樂趣與數值方向。負責 `docs/GAME_DESIGN.md`、`docs/ART_DIRECTION.md`、`docs/BALANCE.md`。
- **引擎 Agent**：核心邏輯、經濟模型與技術架構。負責 `src/engine/**`。
- **前端 Agent**：介面、動畫、操作與視覺實作。負責 `src/ui/**` 以及遊戲樣式（`src/App.css`、`src/index.css` 等）。
- **QA Agent**：獨立試玩、測試與品質驗收。負責 `tests/e2e/**`、`docs/QA_REPORT.md`。QA 對 P0、P1 缺陷具有獨立阻擋正式交付的權限。

## Git 工作流程

- 共用 Repository：https://github.com/OwenLu0125/cashflow-game（名稱維持 `cashflow-game`，見 D-001）。
- 請勿在共用 clone `/workspace/cashflow-game` 切換分支或改動其工作區。各角色使用獨立 worktree：
  - 製作人：`/workspace/cq-producer`，分支 `producer/*`
  - 設計：`/workspace/cq-design`，分支 `design/*`
  - 引擎：`/workspace/cq-engine`，分支 `engine/*`
  - 前端：`/workspace/cq-frontend`，分支 `frontend/*`
  - QA：`/workspace/cq-qa`，分支 `qa/*`
- 建立 worktree 範例：

  ```bash
  git -C /workspace/cashflow-game fetch
  git -C /workspace/cashflow-game worktree add -b <role>/<topic> /workspace/cq-<role> origin/main
  ```

- 開 Pull Request 指向 `main`。僅製作人（或指定整合者）合併。禁止未經授權的強制推送，也不得覆寫其他成員的成果。
- 共用契約 `src/engine/types.ts` 變更前，必須通知引擎與前端負責人。
- 不要讓多個 Codex session 同時修改同一個工作目錄。一個 worktree 同一時間只跑一個 Codex session。

## Codex

- 執行檔：`/home/box/.local/bin/codex`
- 交付給 Codex 的任務必須包含：任務目標、相關專案文件、可修改的檔案範圍、不可破壞的既有功能、驗收標準、必須執行的測試。
- 程式完成後由對應 Agent 審查。不得將尚未執行的工具操作或測試描述為已完成。

## 常用指令

在專案根目錄執行：

- `npm install`
- `npm run dev` — 本機開發伺服器
- `npm run build` — TypeScript 檢查並建置
- `npm test` — Vitest 單元測試
- `npm run lint` — ESLint
- `npm run e2e` — Playwright 端對端測試（需先安裝瀏覽器：`npx playwright install`）

## 決策與驗收

- 專業領域內的低風險決策由該領域負責人自主決定。跨領域爭議由製作人裁決，並記錄於 `docs/DECISIONS.md`。
- QA 可因未解的 P0／P1 缺陷阻擋本輪正式交付。

## E2E port per worktree
`playwright.config.ts` never reuses an existing server and fails loudly if its port is taken. Set `E2E_PORT` per worktree:
cq-engine 5174, cq-frontend 5175, cq-design 5176, cq-qa 5177, cq-producer 5178 (main clone uses default 5173).
Example: `E2E_PORT=5177 npx playwright test`.

## Branching from Sprint 2 (D-007)
- `develop` is the integration branch. Every engine/*, frontend/*, design/*, qa/* branch starts from `develop` and opens its PR against `develop`.
- The producer reviews, runs `npm run test:all`, lint, build and `E2E_PORT=5178 npx playwright test`, then squash-merges into `develop`.
- After QA_PASS on `develop`, the producer merges `develop` into `main` (merge commit, no squash) and redeploys GitHub Pages.
- `main` only receives accepted releases. `gh-pages` holds the built site and is updated by the producer only.
