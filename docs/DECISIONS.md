# 決策紀錄（DECISIONS）

負責人：製作人

重大或跨領域決策記在這裡，避免只靠聊天記憶。

## D-001 倉庫名稱維持 cashflow-game

- 日期：2026-12-05
- 決策：GitHub 倉庫繼續使用 `OwenLu0125/cashflow-game`，不更名為 `cashflow-quest`。
- 理由：產品名稱是 Cashflow Quest，但倉庫更名目前不可行；文件與介面使用產品名，倉庫 URL 保持現況。
- 影響：所有文件、PR 與 clone 位址以此為準。

## D-002 技術棧

- 日期：2026-12-05
- 決策：Vite + React + TypeScript；單元測試用 Vitest；端對端測試用 Playwright。
- 理由：適合單頁遊戲原型、型別安全，且能讓引擎與 UI 並行開發、以測試守住契約。
- 影響：專案根目錄即為應用程式；指令見 `AGENTS.md`。

## D-003 Worktree 與分支工作流

- 日期：2026-12-05
- 決策：各角色使用獨立 Git worktree（`/workspace/cq-<role>`）與對應分支前綴（`producer/*`、`design/*`、`engine/*`、`frontend/*`、`qa/*`）。PR 指向 `main`，僅製作人合併。禁止強制推送。不得在共用 clone `/workspace/cashflow-game` 上切換分支或改動工作區。
- 理由：多位 Agent 可能同時使用 Codex，需要隔離工作目錄，避免互相覆蓋。
- 影響：檔案責任與契約變更通知規則見 `AGENTS.md`。
