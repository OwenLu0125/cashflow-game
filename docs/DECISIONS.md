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

## D-004 結算週期與勝負條件（2026-12-05）
- 一回合 = 一個月，所有收支以月顯示；一局 20–24 回合（約 10–15 分鐘）。
- 勝利：每回合結算後檢查，被動收入 ≥ 總支出且連續維持 2 回合。
- 失敗：回合用完未達成，或現金 < 0 且無法再借款。
- 所有數值集中在 `src/engine/config/`，由設計 Agent 調整。
- Tailwind 由前端 Agent 在其第一個 PR 加入。

## D-005 勝利判定與交易規則（2026-12-05）
- 勝利判定使用基準被動收入（所有景氣係數視為 100%），仍需連續 2 回合 ≥ 總支出。
- 結局：`phase` 只表示月內步驟；勝負看 `status`（`won` / `lost` + `reason: 'timeout' | 'bankrupt'`），不新增 timeout phase。
- 資產貸款本金 = 景氣成交價 − 頭期。賣出或未買的卡進棄牌堆，同月不回市場，牌堆抽完才重洗。
- 引擎模擬結果放 `src/engine/BALANCE_NOTES.md`（引擎負責）；BALANCE.md 歸設計。

## D-006 平衡驗收目標與 B-7 定義（2026-12-05）
- 主要目標：引擎模擬器的「合理打法」勝率 40–55%，破產率 10–20%。
- 次要目標：QA 貪婪機器人（tests/qa）勝率 55–65%；亂玩勝率任何職業 ≤ 15%（B-4）。
- 最終以瀏覽器真人試玩對照校正。
- B-7：一次性事件毛額 ≤ 最低月薪職業的一個月薪水。
- CQ-005：平衡 PR 合併後破產率仍 < 10% 即升 P1，阻擋 Sprint 1 交付。

## D-007 分支策略與部署（2026-12-10）
- Sprint 2 起所有功能分支從 `develop` 開、PR 指向 `develop`；develop 經製作人與 QA 驗收後才合併到 `main`。
- `main` 透過 `gh-pages` 分支部署到 GitHub Pages（https://owenlu0125.github.io/cashflow-game/），build 時設定 `PAGES_BASE=/cashflow-game/`。
