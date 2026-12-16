# Cashflow Quest 品質報告（QA Report）

負責人：QA Agent（Independent QA Lead）  
儲存庫：https://github.com/OwenLu0125/cashflow-game  
檔案責任：`docs/QA_REPORT.md`、`tests/e2e/**`（見 `AGENTS.md`）  
最後更新：2026-12-05（Asia/Taipei, UTC+8，引擎獨立測試與平衡驗證，`main` @ `6cfbdc0`）

---

## 1. 目的

本文件是 Cashflow Quest 的正式品質紀錄，用來追蹤驗收標準、問題、每次建置的測試結果，以及修復後的重新驗證。QA 的責任不是證明其他 Agent 做得很好，而是主動找出真正影響玩家體驗的問題，並確認這些問題已經修復。依據 `AGENTS.md`，QA 對未關閉的 P0、P1 具有獨立阻擋正式交付的權限。

測試必須實際操作遊戲（Playwright 或等效瀏覽器工具），而不是只閱讀程式碼或採信其他 Agent 的自我報告。試玩範圍與方法見 [`docs/QA_TEST_PLAN.md`](./QA_TEST_PLAN.md)。

目前（2026-12-05，`main` @ `8a42c4d`）倉庫已有 Vite + React + TypeScript scaffold、Vitest、ESLint、Playwright 設定與團隊文件，但尚無可否玩的遊戲：`src/App.tsx` 僅為占位畫面，引擎只匯出契約型別。本報告已寫下驗收門檻與問題範本；完整五人物誌試玩將在可遊玩切片出現後立即開始，本次僅對應用根路徑做煙霧測試。

---

## 2. 嚴重程度定義

| 等級 | 定義 | 典型例子 | 對驗收的影響 |
|------|------|----------|----------------|
| **P0** | 遊戲無法運作、存檔損壞、或重大經濟漏洞 | 無法開新局或結束一局；存檔損毀導致進度遺失；可無限刷錢或讓金錢計算崩潰 | 阻擋正式驗收 |
| **P1** | 核心功能錯誤，或嚴重影響體驗 | 勝負判定錯誤、發薪／利息計算錯誤、無法結束回合、關鍵流程卡住、主要操作在常見裝置無法使用 | 阻擋正式驗收 |
| **P2** | 一般功能、介面或平衡問題 | 次要功能異常、文案或規格文件不一致、數值偏離但未構成漏洞、版面錯位、平衡不佳但有替代策略 | 列入後續修復與品質風險，不單獨阻擋驗收 |
| **P3** | 細節改善建議 | 動畫微調、文案潤飾、無障礙加強、重玩提示等 polish | 建議修正，不阻擋驗收 |

判定原則：看玩家會受到什麼傷害，而非字面描述。可穩定複製並破壞勝負結構的經濟漏洞一律升為 P0。

---

## 3. 正式驗收門檻（Acceptance Gate）

對齊 `PLAN.md` 的 Sprint 1 驗收條件，並以 `docs/DECISIONS.md` **D-004** 為勝負規則的準據。在以下條件全部滿足前，**不得宣稱遊戲已通過正式驗收**，亦不得宣稱本輪正式交付通過：

1. **無未關閉的 P0、P1**（狀態為 Open／In Progress／Fixed 待驗證／Reopened 皆視為未關閉）。
2. **必須能從「新遊戲」在瀏覽器中順利完成完整的一局**，走到勝利或失敗（回合用完或現金 < 0 且無法再借款），過程中不得依賴隱藏指令、手動改狀態或略過核心流程。
3. **勝利與失敗判定符合 D-004**：每回合結算後檢查「被動收入 ≥ 總支出」且須連續維持 2 回合才算勝利；失敗為回合用完未達成，或現金 < 0 且無法再借款。一回合 = 一個月，收支以月顯示，一局 20–24 回合。
4. **`npm run build` 與 `npm test` 通過**。設計 Agent 已完成體驗審查並記錄結論（見 `PLAN.md`）。
5. 測試計畫中標記為「驗收必測」的項目（規則與財務計算、勝負條件、存檔讀檔、主要裝置／瀏覽器煙霧測試）已在當次可遊玩建置上實際執行，並有紀錄。
6. 已修復的 P0／P1 必須經過重新驗證（寫入「重新驗證結果＋日期」）後才能關閉。

P2／P3 不單獨阻擋正式驗收，但須在本報告中可見。

---

## 4. 問題紀錄範本

每筆問題使用下列欄位。編號格式為 `CQ-XXX`（三位數、由 QA 依發現順序遞增，例如 `CQ-001`）。

| 欄位 | 說明 |
|------|------|
| **ID** | `CQ-001` 形式的唯一編號 |
| **嚴重程度** | P0 / P1 / P2 / P3 |
| **範圍（Area）** | 例如：規格、開局、回合流程、財務計算、交易、市場卡、存檔、UI、動畫、行動裝置、效能、平衡／漏洞 |
| **重現步驟** | 從已知起點（建議含種子／職業／回合數，若當時已支援）逐步列出 |
| **預期結果** | 依 D-004 與已凍結規格應發生的事 |
| **實際結果** | 實際觀察到的行為（或文件現況） |
| **證據** | 截圖、錄影、測試紀錄、log 或文件路徑／連結（建議放 `docs/qa-evidence/` 或測試產出路徑） |
| **負責 Agent** | `設計`／`引擎`／`前端` 三選一（必要時可加註協同，但仍須指定主要負責人） |
| **狀態** | Open／In Progress／Fixed（待驗證）／Verified／Won't Fix／Duplicate／Reopened |
| **重新驗證結果＋日期** | 修復後由 QA 實測的結論，並註明日期（Asia/Taipei, UTC+8） |

單筆問題展開書寫時，使用此格式：

```
### CQ-XXX — <簡短標題>
- 嚴重程度：
- 範圍：
- 重現步驟：
  1.
  2.
- 預期結果：
- 實際結果：
- 證據：
- 負責 Agent：
- 狀態：
- 重新驗證結果＋日期：
```

---

## 5. 問題清單

| ID | 嚴重程度 | 範圍 | 標題 | 負責 Agent | 狀態 | 重新驗證結果＋日期 |
|----|----------|------|------|------------|------|--------------------|
| CQ-001 | P2 | 規格 | 勝負條件文件與 D-004 不一致 | 設計 | Verified | 2026-12-05 `d0cc0aa` |
| CQ-002 | P2 | 引擎／UI 契約 | `availableActions().repayable[].maxRepay` 不是引擎接受的還款額 | 引擎 | Verified | 2026-12-05 `d0cc0aa`（PR #8） |
| CQ-003 | P2 | 平衡 | 合理玩法勝率遠高於 B-2（40–55%）；B-6 勝利月份過早 | 設計（數值）／引擎（設定） | Verified | 2026-12-09：QA 貪婪 bot 三職業 63.0%（63.7／58.6／66.6），勝利月 18.8／17.5／19.6；**2026-12-09 於 main `43397ef` 重跑確認（main 重新驗證）** |
| CQ-004 | P2 | 平衡 | 隨機玩法 rider 勝率 19.3% 違反 B-4（< 15%） | 設計 | Verified | 2026-12-09：randomBal6 最高 rider 12.7%（≤ 15%）；randomLegal ≤ 0.3%；**2026-12-09 於 main `43397ef` 重跑確認（main 重新驗證）** |
| CQ-005 | P2 | 平衡／規則 | 一般玩法下破產結局幾乎不可達 | 設計 | Verified | 2026-12-09：貪婪 bot 破產 12.5／21.5／7.2%，平均 13.7%（10–20%）；**2026-12-09 於 main `43397ef` 重跑確認（main 重新驗證）** |
| CQ-006 | P3 | 規格 | E10 最高返還 3,000 大於 rider 月薪 2,600（B-7 字面） | 設計 | Verified | 2026-12-09：E10 最高 2,300 ≤ 最低月薪 2,350（引擎設定測試）；**2026-12-09 於 main `43397ef` 重跑確認（main 重新驗證）** |
| CQ-007 | P3 | 規格 | 規格未定義／互相矛盾之處（QA 為測試所作的假設） | 設計 | Verified | 2026-12-09：設計 §8.1 已回覆 A-1～A-6，oracle 已對齊；**2026-12-09 於 main `43397ef` 重跑確認（main 重新驗證）** |
| CQ-008 | P3 | 平衡（已知偏差） | 工程師：QA 貪婪勝率 66.6%（> 65%）、破產 7.2%（< 10%） | 設計 | Noted（Sprint 1 已知偏差，不阻擋） | — |
| CQ-009 | P3 | 平衡（已知偏差） | 外送騎士破產率 21.5–22.0%，貼著製作人上限 22%；1,000 局無法判定是否 ≤ 22% | 設計 | Noted（製作人接受，不阻擋） | — |
| CQ-010 | P2 | UI／手機 | 手機買入抽屜的「買入」與「結束本月」重疊：雙擊買入會直接結束本月 | 前端 | Verified | 2026-12-09 `f5cf625`（#16）：桌面／手機各雙擊買入，皆買入一次、回合仍為 1；`playtest.spec.ts` 對應測試改為一般測試並通過 |
| CQ-011 | P2 | UI／桌面 | 結算動畫期間「結束本月」仍可點：連點連續跳過多個月 | 前端 | Verified | 2026-12-09 `f5cf625`（#16）：桌面／手機，結算動畫中連點「結束本月」5 次、連按 e／Enter／Space／Esc／r,l,1,b 各 6 次，回合皆只 +1；`playtest.spec.ts` 對應測試改為一般測試並通過 |
| CQ-012 | P2 | UI／存檔 | 重新整理後遊戲進度遺失（UI 無存檔／續玩） | 前端 | Fixed（待 #29 合併） | 2026-12-16：PR #29 `2867d64` 桌面／手機重新整理續玩通過；`playtest.spec.ts` 的 CQ-012 `test.fail` 已移除 |
| CQ-013 | P2 | UI／存檔 | 雙分頁：舊分頁的操作覆寫另一分頁較新的存檔 | 前端 | Fixed（#29） | 2026-12-16：PR #29 `2867d64`，`{rev,data}` 信封＋過期寫入防護；`save-load.spec.ts` 雙分頁測試通過 |
| CQ-014 | P2 | 引擎／存檔 | 引擎 deserialize 驗證缺口（CQ-014～017：貸款本金 > 0、rateBp ≥ 0、rerollsThisTurn ≥ 0、進行中 lastSettledTurn = turn−1、phase event 需有未解決事件） | 引擎 | Verified（#21） | 2026-12-16：#21 `5212604` 已合併 develop `f6791cc` |
| CQ-015 | P2 | 引擎／存檔 | 引擎 deserialize 驗證缺口（CQ-014～017：貸款本金 > 0、rateBp ≥ 0、rerollsThisTurn ≥ 0、進行中 lastSettledTurn = turn−1、phase event 需有未解決事件） | 引擎 | Verified（#21） | 2026-12-16：#21 `5212604` 已合併 develop `f6791cc` |
| CQ-016 | P2 | 引擎／存檔 | 引擎 deserialize 驗證缺口（CQ-014～017：貸款本金 > 0、rateBp ≥ 0、rerollsThisTurn ≥ 0、進行中 lastSettledTurn = turn−1、phase event 需有未解決事件） | 引擎 | Verified（#21） | 2026-12-16：#21 `5212604` 已合併 develop `f6791cc` |
| CQ-017 | P2 | 引擎／存檔 | 引擎 deserialize 驗證缺口（CQ-014～017：貸款本金 > 0、rateBp ≥ 0、rerollsThisTurn ≥ 0、進行中 lastSettledTurn = turn−1、phase event 需有未解決事件） | 引擎 | Verified（#21） | 2026-12-16：#21 `5212604` 已合併 develop `f6791cc` |
| CQ-018 | P3 | 引擎／存檔 | deserialize 數值範圍檢查：進行中的負現金、phase `action` 但事件未解決 | 引擎 | Open（延後至下一輪） | — |
| CQ-019 | P3 | 平衡 | 包租公流派偏強（護理師 41.9%） | 設計 | Accepted（設計接受） | — |
| CQ-020 | P3 | UI／平板 | #27 的「已購」印章造成平板版面卡名換行 | 前端 | Open | — |

### CQ-001 — 勝負條件文件與 D-004 不一致

- 嚴重程度：P2
- 範圍：規格
- 重現步驟：
  1. 閱讀 `docs/DECISIONS.md` D-004。
  2. 對照 `docs/GAME_DESIGN.md`「願景與勝負」、`PLAN.md` 產品基準／驗收敘述，以及 `src/engine/types.ts` 對 `GamePhase` 的註解。
- 預期結果：已提交的設計、計畫與引擎契約註解，與 D-004 使用同一套勝負規則（結算後被動收入 ≥ 總支出，且連續 2 回合；失敗含回合用完或無法借款的負現金）。
- 實際結果：D-004 已凍結為「≥ 且連續 2 回合」。`GAME_DESIGN.md`、`PLAN.md` 與 `types.ts` 註解仍寫「被動收入 > 支出」，且未提及連續兩回合或回合上限失敗。若引擎／前端依過時文字實作，將發生 P1 級勝負判定錯誤。
- 證據：`docs/DECISIONS.md`（D-004）、`docs/GAME_DESIGN.md`、`PLAN.md`、`src/engine/types.ts`（`main` @ `8a42c4d`）
- 負責 Agent：設計（`GAME_DESIGN.md` 為其檔案；`PLAN.md` 與契約註解需製作人／引擎一併修正）
- 狀態：Verified（已修復並重驗）
- 重新驗證結果＋日期：2026-12-05 @ `d0cc0aa`：`PLAN.md`（e99fc67）L5／L7、`GAME_DESIGN.md`（PR #3／#4）L22、L67–68、`src/engine/types.ts`（PR #5）L43 均為「基準被動收入 ≥ 總支出且連續 2 回合」，與 D-004／D-005 一致；QA oracle 的勝負判定測試（含相等邊界與連續中斷重置）對引擎通過。殘留的 `timeout` phase 文字（GAME_DESIGN L130／L144）另列 CQ-007。

在設計與契約文字對齊 D-004 之前，QA 一律以 **D-004** 作為驗收準據，不自行發明規則。

### CQ-002 — `availableActions().repayable[].maxRepay` 不是引擎接受的還款額

- 嚴重程度：P2（UI 契約錯誤；前端若以 `maxRepay` 做「全數還款」按鈕，點下去會被引擎拒絕。不影響結算或金額正確性）
- 範圍：引擎／選擇器（`availableActions`）
- 重現步驟：
  1. 以 `tests/qa/qa-harness.ts` 的 `playRandomGame(E, 6004, { stopAtTurn: 7, maxActionsPerMonth: 5 })` 取得第 7 月行動階段狀態：現金 3,720，貸款 `L1`（personal，本金 4,000）。
  2. 呼叫 `availableActions(state).repayable`，得 `[{ loanId: 'L1', maxRepay: 3720 }]`。
  3. `dispatch(state, { type: 'REPAY_LOAN', turn: 7, loanId: 'L1', amount: 3720 })`。
  - 自動化：`tests/qa/invariants.test.ts`「CQ-002：repayable.maxRepay 必須是引擎實際接受的還款額」（修復後已改為一般 `it`）。
- 預期結果：`maxRepay` 是可實際執行的最大額（1,000 的倍數，或能全額還清時的本金）：此例應為 3,000。
- 實際結果：`maxRepay = min(本金, 現金) = 3,720`；dispatch 回 `INVALID_ACTION: Repay a multiple of 1000 or the full principal`。
- 證據：`tests/qa/invariants.test.ts`（`it.fails` 測試，移除 `.fails` 即可重現失敗訊息）；規則出處 `docs/GAME_DESIGN.md` 貸款段（1,000 倍數）。
- 負責 Agent：引擎
- 狀態：Verified（已修復並重驗）
- 重新驗證結果＋日期：2026-12-05，PR #8（6be1909，合併為 `d0cc0aa`）：QA 在獨立 worktree 執行 `npm run test:all` 通過（引擎 21／QA 153 通過、4 預期失敗）；本測試由 `it.fails` 改為 `it`，斷言與 seed 範圍未放寬；seed 6004 第 7 月的 `maxRepay` 現為可被 dispatch 接受的合法額。
- 重新驗證結果＋日期：—

### CQ-003 — 合理玩法勝率遠高於 B-2 目標；B-6 勝利月份過早

- 嚴重程度：P2（`docs/BALANCE.md` B-2／B-6 標記為 P2；但等同「存在近乎必勝的單一策略」，建議在正式驗收前處理）
- 範圍：平衡
- 重現步驟：`node tests/qa/sim.report.ts 1000`（策略 `reasonable`，種子 `qa-sim-<職業>-<n>`，QA 自行實作，未使用引擎 sim）；縮小版測試：`tests/qa/sim.qa.test.ts` 「CQ-003」兩則（`it.fails`）。
- 預期結果：B-2：三職業平均 40–55%，單一職業 20–70%；B-6：平均勝利月份 16–22。
- 實際結果（1,000 局／職業）：nurse 100.0%、rider 93.8%、engineer 100.0%，平均 97.9%；平均勝利月份 nurse 15.2、rider 18.7、engineer 12.8（nurse、engineer 早於 16）。引擎自測為 79.0%（nurse 87.7／rider 64.6／engineer 84.7）；兩套 bot 都遠高於目標，QA bot 只是更接近 GAME_DESIGN §BALANCE §6 的「貪心＋合理」描述。槓桿套利（衰退買／繁榮賣）亦有 83.6%（引擎宣稱 71.7%）。
- 證據：`docs/qa-evidence/sim-results.{md,json}`
- 負責 Agent：設計（調整卡牌數值、薪資／支出、回合上限）；引擎配合 `DEFAULT_CONFIG`
- 狀態：Verified（待 PR #10／#12 合併後於 main 複驗）
- 重新驗證結果＋日期：2026-12-09，組合樹（main + PR #10 @ 8b2f15c + PR #12 @ 3009de5／3d1fdfd）：QA 獨立貪婪 bot 勝率 nurse 63.7%／rider 58.6%／engineer 66.6%，平均 63.0%（目標 55–65%）；平均勝利月份 18.8／17.5／19.6（目標 16–22）；套利＋槓桿平均 48.4% ≤ 貪婪 + 10；沒有任何策略 ≥ 75%。引擎自家 bot（主要基準 40–55%）依引擎報告 nurse 42.8／rider 49.4／engineer 41.2，本 PR 未獨立重跑引擎 sim。證據：`docs/qa-evidence/sim-results.md`；測試：`tests/qa/sim.qa.test.ts`。
- main 重新驗證：2026-12-09 `main` @ `43397ef`（含 #10／#12／#15／#16／#17）：`npm run test:all`（引擎＋UI 38、QA 182 通過，含新增 #15 對帳 19 則）與 `node tests/qa/sim.report.ts 1000` 結果與組合樹完全相同，維持 Verified。

### CQ-004 — 隨機玩法 rider 勝率 19.3% 違反 B-4

- 嚴重程度：P2
- 範圍：平衡
- 重現步驟：`node tests/qa/sim.report.ts 1000`（策略 `randomBal6`：每月最多 6 個隨機合法動作，隨機選事件）；縮小版：`tests/qa/sim.qa.test.ts`「CQ-004」（`it.fails`）。
- 預期結果：隨機玩法勝率「明顯較低，< 15%」（B-4）。
- 實際結果：nurse 12.0%、rider **19.3%**、engineer 6.4%（平均 12.6%）。完全隨機的 `randomLegal`：1.1%。引擎自測 8.5%（rider 14.6%，貼著門檻）。結論：B-4 對 bot 定義敏感，但 rider 在較「有章法的隨機」下明顯超標，且與 CQ-003 同源（獲利過容易）。
- 證據：`docs/qa-evidence/sim-results.md`
- 負責 Agent：設計
- 狀態：Verified（待 PR #10／#12 合併後於 main 複驗）
- 重新驗證結果＋日期：2026-12-09，組合樹：randomBal6 nurse 4.7%／rider 12.7%／engineer 2.7%；randomLegal 0.0／0.3／0.1%；全部 ≤ 15%。
- main 重新驗證：2026-12-09 `main` @ `43397ef`（含 #10／#12／#15／#16／#17）：`npm run test:all`（引擎＋UI 38、QA 182 通過，含新增 #15 對帳 19 則）與 `node tests/qa/sim.report.ts 1000` 結果與組合樹完全相同，維持 Verified。

### CQ-005 — 一般玩法下破產結局幾乎不可達

- 嚴重程度：P2（若設計要求「破產」為真實風險結局，視同 P1「失敗條件不可達」；目前判定為 P2，因為 `bankrupt` 路徑存在且已被單元測試覆蓋，只是玩家幾乎碰不到）
- 範圍：平衡／規則
- 重現步驟：`node tests/qa/sim.report.ts 1000`；非刻意策略 6 種 × 3 職業 × 1,000 局＝18,000 局，`bankrupt` 為 0。唯一可達路徑：策略 `reckless`（rider 全力槓桿並刻意選 E09-B）27／1,000 局破產，種子 `qa-sim-rider-16`、`qa-sim-rider-18`、`qa-sim-rider-78`（均以 `tests/qa/sim.qa.ts` 的 `playOne(E, 'reckless', 'rider', seed)` 重現）。自動化：`tests/qa/sim.qa.test.ts`「CQ-005」（`it.fails`）。
- 預期結果：BALANCE 的失敗條件包含「現金 < 0 且信用額度不足」，玩家犯錯（過度槓桿、遇到負面事件）時應有可感知的破產風險。
- 實際結果：三職業月薪 > 基本支出，現金不會自然下滑，且緊急貸款（信用額度 = 3×薪資 + 3×上次被動收入）會自動補足赤字，所以無論隨機或合理玩法都不會破產；與引擎自測「12,000 局零破產」一致。引擎宣稱成立，但這同時代表失敗條件之一在實務上缺席。
- 證據：`docs/qa-evidence/sim-results.md`（reckless 列）
- 負責 Agent：設計（信用額度、事件強度）
- 狀態：Verified（待 PR #10／#12 合併後於 main 複驗）
- 重新驗證結果＋日期：2026-12-09，組合樹：破產在一般玩法可達。QA 貪婪 bot 破產 nurse 12.5%／rider 21.5%／engineer 7.2%，平均 13.7%（B-8 10–20%，未觸發 P1）；隨機、套利、只按結束回合皆有破產（只按結束回合 17.8–33.5%）。
- main 重新驗證：2026-12-09 `main` @ `43397ef`（含 #10／#12／#15／#16／#17）：`npm run test:all`（引擎＋UI 38、QA 182 通過，含新增 #15 對帳 19 則）與 `node tests/qa/sim.report.ts 1000` 結果與組合樹完全相同，維持 Verified。

### CQ-006 — E10 最高返還 3,000 大於 rider 月薪 2,600

- 嚴重程度：P3
- 範圍：規格（B-7）
- 重現步驟：讀 `docs/BALANCE.md` L100（E10：投入 1,000，返還 0／500／2,000／3,000 各 25%）與 B-7（一次性 ≤ 1 × 薪資）；`PROFESSIONS.rider.salary = 2600`。
- 預期結果：單一事件一次性金額不超過 1 × 薪資。
- 實際結果：毛額 3,000 > 2,600（rider）；扣除投入 1,000 後淨額 +2,000 在限制內。引擎照 BALANCE 實作，無實作錯誤；是 B-7 以毛額或淨額計算的規格歧義。此事件也無法「直接造成勝負」（QA 的 B-3／事件測試皆未發現）。
- 證據：`tests/qa/oracle.ts`（E10 期望值）、`tests/qa/oracle.test.ts`
- 負責 Agent：設計（決定 B-7 計淨額，或把最高返還降到 2,500）
- 狀態：Verified（待 PR #10／#12 合併後於 main 複驗）
- 重新驗證結果＋日期：2026-12-09：引擎設定 E10 最高返還 2,300、E01 +2,000，皆 ≤ 最低月薪（外送騎士 2,350）；永久支出變動最大 +150（E09-A）。測試：`engine.contract.test.ts`「B-7（D-006）」與 oracle 漂移檢查。
- main 重新驗證：2026-12-09 `main` @ `43397ef`（含 #10／#12／#15／#16／#17）：`npm run test:all`（引擎＋UI 38、QA 182 通過，含新增 #15 對帳 19 則）與 `node tests/qa/sim.report.ts 1000` 結果與組合樹完全相同，維持 Verified。

### CQ-007 — 規格未定義／互相矛盾之處（QA 採用的假設）

- 嚴重程度：P3
- 範圍：規格
- 內容（QA oracle 的假設編號見 `tests/qa/oracle.ts`）：
  - A-1：信用額度的「上次結算被動收入」用基準或實際（含繁榮加成）未明，QA 採實際被動；引擎一致。
  - A-2：`GAME_DESIGN.md` 結算偽碼字面順序可讓「勝利」覆寫「破產」；流程圖與 D-005 為破產優先，QA 與引擎皆採破產優先。
  - A-3：「淨值」未定義（B-5 用到）；QA 採清算淨值＝現金＋Σ售價−負債。
  - A-4：市場牌堆結構（D-005）只描述洗牌／棄牌，未定義每階層張數；引擎每階層 2 份（見 `BALANCE_NOTES`），QA 僅測守恆。
  - A-5：景氣係數乘法的捨入未寫；QA 與引擎皆 floor（目前卡面數字皆整除，無實際差異；自訂設定測試已覆蓋 ceil／floor 邊界）。
  - A-6：協同「每張其他…」未說明左右方向；QA 與引擎皆以整個資產板計數。
  - 文件矛盾：`GAME_DESIGN.md` L24「被動收入恆為 0」與 E11 免費車庫 G1（+100 現金流、被動 100）並存（不影響 B-3，因為仍遠低於支出）；`GAME_DESIGN.md` L130／L144 仍列 `timeout` 為 `GamePhase`，與 D-005／`status.reason` 不一致（與 CQ-001 同類）。
- 負責 Agent：設計
- 狀態：Verified（待 PR #10／#12 合併後於 main 複驗）
- 重新驗證結果＋日期：2026-12-09：GAME_DESIGN §8.1 已逐條回覆 A-1～A-6（A-1 實際被動含景氣加成；A-2 破產優先；A-3 清算淨值；A-4 每階層每張 2 份；A-5 floor／頭期利息 ceil；A-6 不分左右）；QA oracle 與設計一致。「被動收入恆為 0」與 `timeout` phase 兩處文件矛盾已改正。
- main 重新驗證：2026-12-09 `main` @ `43397ef`（含 #10／#12／#15／#16／#17）：`npm run test:all`（引擎＋UI 38、QA 182 通過，含新增 #15 對帳 19 則）與 `node tests/qa/sim.report.ts 1000` 結果與組合樹完全相同，維持 Verified。

### 獨立引擎驗證結論（2026-12-05）

- 引擎 vs QA 獨立 oracle：契約、結算、貸款、買賣、選擇器、存檔：**未發現公式或規則偏差**（oracle 55、契約 73、不變量／屬性 20 項測試；其中 1 項 `it.fails` 對應 CQ-002）。
- B-3（只按結束回合 1,000 局 × 3 職業）：0 勝、0 破產、全部 timeout，**通過**。B-5（隨機序列金錢守恆、無無限刷錢、最高現金受限）：**通過**；未發現 P0 經濟漏洞。
- 引擎自述數字的驗證：只按結束回合 0%（確認）；零破產（確認，見 CQ-005）；E10 3,000 > rider 薪資（確認，見 CQ-006）；合理玩法 79%、隨機 8.5%、套利 71.7%（**無法在 QA 自己的 bot 上重現**：97.9%／12.6%／83.6%，皆更高；方向相同，詳見 CQ-003、CQ-004）。
- 變異測試（暫時改引擎，已還原）：11 種改動中 9 種被獨立測試抓到，其餘 2 種為等價變異或由後補的自訂設定測試覆蓋。

### CQ-008 — 工程師偏離 D-006 的次要目標（已知偏差）

- 嚴重程度：P3
- 範圍：平衡
- 重現步驟：`node tests/qa/sim.report.ts 1000`，策略 `reasonable`、職業 engineer（種子 `qa-sim-engineer-0…999`）；3,000 局：勝率 66.8%（CI 65.1–68.4）、破產 6.6%（5.8–7.6）。
- 預期結果：QA 貪婪 bot 55–65%、破產 10–20%（三職業平均；單一職業不強制）。
- 實際結果：三職業平均皆達標（63.0%／13.7%），但工程師單獨偏易（勝率 > 65%，破產 < 10%）。引擎自家 bot 工程師 41.2%／破產 6.8%。
- 證據：`docs/qa-evidence/sim-results.md`
- 負責 Agent：設計
- 狀態：Noted（製作人決定列為 Sprint 1 已知偏差，待瀏覽器真人試玩後再調）
- 重新驗證結果＋日期：—

### CQ-009 — 外送騎士破產率貼著上限 22%（已知偏差）

- 嚴重程度：P3
- 範圍：平衡
- 重現步驟：同上，職業 rider；1,000 局 21.5%（Wilson 95% CI 19.1–24.2%）；5,000 局 21.8%（20.7–22.9%）。引擎報告 22.0%／1,000 局（CI 約 19.5–24.7%）。
- 預期結果：製作人上限：外送騎士合理玩法破產率 ≤ 22%。
- 實際結果：點估計在上限上下；1,000 局的抽樣誤差約 ±2.6 點，統計上無法區分「22.0%」與「≤ 22%」；5,000 局 CI 上緣 22.9% 略高於上限。測試以 1,000 個固定種子的點估計 ≤ 22% 作為回歸護欄。
- 證據：`docs/qa-evidence/sim-results.md`（補充：信賴區間）、`tests/qa/sim.qa.test.ts`
- 負責 Agent：設計
- 狀態：Noted（製作人接受為已知偏差）
- 重新驗證結果＋日期：—

### CQ-010 — 手機買入抽屜的「買入」與「結束本月」重疊，雙擊會買入並直接結束本月

- 嚴重程度：P2（不可逆操作被誤觸；不損毀狀態）
- 範圍：UI／手機（390×844）
- 重現步驟：
  1. 開新局 → 護理師。
  2. 點第 1 張市場卡（`offer-0` 的 `.card-control`）開啟抽屜。
  3. 在 `btn-buy-0`（y 785–829）中心連點兩次（實體滑鼠／觸控；`btn-end-turn` 位於 y 781–837）。
- 預期結果：買入一次，仍在第 1 月。
- 實際結果：第一下買入（現金 3,000 → 2,600，支出 2,600 → 2,520）並關閉抽屜，第二下落在「結束本月」上：進入第 2 月（現金 4,080），本月其他操作機會損失。
- 證據：`tests/e2e/playtest.spec.ts`（`test.fail`，CQ-010）；截圖 `docs/qa-evidence/e2e/mobile-drawer.png`
- 負責 Agent：前端（抽屜按鈕與底部列不應重疊，或結束本月需防連點／確認）
- 狀態：Verified
- 重新驗證結果＋日期：2026-12-09 `f5cf625`（#16）：桌面／手機各雙擊買入，皆買入一次、回合仍為 1；`playtest.spec.ts` 對應測試改為一般測試並通過

### CQ-011 — 結算動畫期間「結束本月」仍可點，連點會連續跳過多個月

- 嚴重程度：P2
- 範圍：UI／桌面（1280×800，預設動畫速度）
- 重現步驟：
  1. 開新局 → 外送騎士，等 800ms。
  2. 實體點擊 `btn-end-turn` 一次，結算動畫（`settlement`）出現。
  3. 動畫期間每 150ms 再點同一位置 3 次。
- 預期結果：只推進 1 個月（動畫期間按鈕停用或忽略，手機版佈局已是停用）。
- 實際結果：第 1 月 → 第 5 月；動畫顯示時 `btn-end-turn` 為 enabled。即時動畫速度下 6 次點擊也會從第 1 月跳到第 3 月。玩家來不及看結算或處理每月機會。
- 證據：`tests/e2e/playtest.spec.ts`（`test.fail`，CQ-011）；截圖 `docs/qa-evidence/e2e/settlement-desktop.png`
- 負責 Agent：前端
- 狀態：Verified
- 重新驗證結果＋日期：2026-12-09 `f5cf625`（#16）：桌面／手機，結算動畫中連點「結束本月」5 次、連按 e／Enter／Space／Esc／r,l,1,b 各 6 次，回合皆只 +1；`playtest.spec.ts` 對應測試改為一般測試並通過

### CQ-012 — 重新整理後遊戲進度遺失（UI 無存檔／續玩）

- 嚴重程度：P2（驗收門檻第 5 項列「存檔讀檔」為必測；若 Sprint 1 未納入存檔，請設計／製作人確認後改為 Won't Fix 並更新驗收範圍）
- 範圍：UI／存檔
- 重現步驟：新局任一職業 → 玩幾個月 → 重新整理頁面。
- 預期結果：可續玩（或至少明確提示進度將遺失）。
- 實際結果：回到標題畫面，進度全部遺失，無任何提示；引擎狀態是可序列化的純物件，但 UI 未使用。
- 證據：`tests/e2e/playtest.spec.ts`（`test.fail`，CQ-012）；`docs/qa-evidence/e2e/reload-desktop.png`
- 負責 Agent：前端
- 狀態：Fixed（待 #29 合併 develop；引擎存檔由 #21 提供）
- 重新驗證結果＋日期：2026-12-16 PR #29 `2867d64`：桌面／手機重新整理後保留目前進度，CQ-012 測試通過

---

## 6. 建置與測試執行紀錄

每次取得新的可遊玩建置（或重要修復）後，新增一列。

| 日期（UTC+8） | 建置／commit | 測試類型 | 環境 | 結果摘要 | 新開／仍開的 P0–P1 | 測試者 |
|---------------|--------------|----------|------|----------|---------------------|--------|
| 2026-12-05 | `main` @ `8a42c4d`（Vite+React+TS scaffold；非可玩切片） | 倉儲盤點＋應用根路徑煙霧測試 | Playwright Chromium（`npm run e2e`，webServer=`npm run dev` @ 127.0.0.1:5173） | 根路徑煙霧測試通過；應用可開啟占位畫面，尚無遊戲流程。開立 CQ-001（P2，規格文件不一致）。非正式驗收。 | 無 | QA Agent |
| 2026-12-05 | `main` @ `6cfbdc0` ＋ `qa/independent-tests`（引擎 Sprint 1 已合併） | 獨立引擎測試＋1,000 局／職業獨立模擬 | Vitest（`npx vitest run --config tests/qa/vitest.config.ts`）、`node tests/qa/sim.report.ts` | oracle 55／契約 73／不變量 20（含 1 項 `it.fails`＝CQ-002）／模擬 9（含 4 項 `it.fails`＝CQ-003／004／005）；B-3、B-5 通過；開立 CQ-002～CQ-007（P2×4、P3×2）。非正式驗收（無可玩 UI）。 | 無 | QA Agent |
| 2026-12-09 | 組合樹：`main` ＋ PR #10（`8b2f15c`）＋ PR #12（`3d1fdfd`，設定同 `3009de5`）＋ `qa/balance-v2` | `npm run test:all`；`node tests/qa/sim.report.ts 1000`；`npm run lint` | Vitest／Node 24（無瀏覽器） | 引擎＋UI 29 通過；QA 163 通過（oracle 58／契約 74／不變量 20／模擬 11），0 失敗、無 `it.fails`。獨立模擬：QA 貪婪 63.0%／破產 13.7%，隨機最高 12.7%，只按結束回合 0 勝，套利 48.4%。CQ-003～007 Verified（組合樹）；新增 CQ-008／009（P3 已知偏差）。無 P0／P1。 | 無 | QA Agent |
| 2026-12-09 | `main` @ `4c38bc1`（UI #11）＋ `qa/balance-v2` | 瀏覽器探索式試玩（Playwright Chromium，桌面 1280×800／手機 390×844，三職業各打到結局）＋UI 連點探測 | 本機 dev server | 6／6 局打到結局（timeout），無 console 錯誤、無 NaN／負數顯示、結局後無可操作按鈕；重抽費用 200／400 正確；事件未處理時結束本月停用。發現 CQ-010／011／012（P2）。平衡手感未評。 | 無 P0／P1 | QA Agent |
| 2026-12-09 | `main` @ `f5cf625`（#16 結算上板、CQ-010／011 修正）＋ `qa/fix-cq010-011` | `npx playwright test`；`npm run test:all`；`npm run lint`；獨立連點／按鍵探測（桌面 1280×800、手機 390×844） | Playwright Chromium／Vitest | Playwright 33 通過（CQ-010／011 的 `test.fail` 已移除、CQ-012 保留）；test:all 引擎＋UI 38、QA 163 通過；lint 乾淨。CQ-010／011 → Verified。 | 無 P0／P1 | QA Agent |
| 2026-12-09 | `main` @ `43397ef`（含 #15 `settlementBreakdown`、#16、#17、E2E_PORT）＋ `qa/main-reverify` | `npm run test:all`；`node tests/qa/sim.report.ts 1000`；`E2E_PORT=5177 npx playwright test`；`npm run lint`；瀏覽器結局（勝利／破產）與手機移動／賣出／還款 | Playwright Chromium（桌面 1280×800、手機 390×844）／Vitest | 引擎＋UI 38、QA 182 通過（含 `tests/qa/settlement-breakdown.contract.test.ts` 19 則：100 種子 × 3 職業共 5,965 次結算＋手工盤面、緊急貸款、E10 待發放、不可變／決定性／自訂設定）；Playwright 33 通過＋新增結局 5 通過（CQ-012 的 `test.fail` 保留）；lint 乾淨。模擬數字與組合樹相同，CQ-003～007 在 main 上維持 Verified。#15：引擎 `settlementBreakdown` 與 QA oracle 逐格小計／倍率步驟（左到右 +x／×y）及 netCashflow、實際 END_TURN 現金差（扣除隨機 E10 返還，且落在 pendingPayoutOptions 內）全部一致，未開立 CQ-013。結局：勝利（pre-win 情境，第 19 月）與破產（rider 真實槓桿玩法，種子 ui-0-0，第 4 月）桌面／手機皆可達，結局後按鍵無可操作控制；手機移動／賣出／借款／還款正確。無 P0／P1。 | 無 | QA Agent |
| 2026-12-10 | `develop` @ `10676ff`（D-007）＋ `qa/cross-browser` | 跨瀏覽器 e2e：完整 Playwright 套件 × Chromium／Firefox／WebKit（每個瀏覽器內含桌面 1280×800 與手機 390×844 兩種版面）；連跑 2 次 | Playwright 1.65.2（headless），`E2E_PORT=5177`，repo 外的暫用設定 | 每個瀏覽器 50 則：48 通過＋2 則 CQ-012 `test.fail`（已知 Open，三種瀏覽器皆如此）。兩輪合計 300 通過，無瀏覽器特有失敗、無偶發失敗；未開立 CQ-013，無測試修改。 | 無 | QA Agent |

---

## 7. 相關文件

- 測試範圍、人物誌、公式檢查與自動化規劃：[`docs/QA_TEST_PLAN.md`](./QA_TEST_PLAN.md)
- 已凍結規則：[`docs/DECISIONS.md`](./DECISIONS.md) D-004
- 協作與檔案責任：[`AGENTS.md`](../AGENTS.md)
- Sprint 1 計畫與驗收條件：[`PLAN.md`](../PLAN.md)
- 引擎契約：[`src/engine/types.ts`](../src/engine/types.ts)
- 自動化 E2E：`tests/e2e/**`
- 獨立引擎測試與模擬：`tests/qa/**`（oracle、契約、不變量、`sim.qa.ts`）；證據 `docs/qa-evidence/sim-results.{md,json}`
