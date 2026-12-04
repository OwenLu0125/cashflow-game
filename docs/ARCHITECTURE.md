# 技術架構（ARCHITECTURE）

負責人：製作人（引擎負責實作細節，前端負責 UI 接入）

## 概覽

Cashflow Quest 是 Vite + React + TypeScript 的單頁網頁遊戲。規則與模擬全部放在純 TypeScript 引擎中，UI 只負責呈現狀態與送出行動。

```
UI (React, src/ui) --action--> engine.step(state, action) -> 新的 GameState
                 <--state---
```

## 引擎

- 純 TypeScript，**不得依賴 DOM、React 或瀏覽器 API**，以便單元測試與未來重播。
- 使用 seeded RNG，同一種子與同一行動序列必須得到相同結果（決定性）。
- 狀態機採 reducer 風格：`step(state, action) -> state`。不原地突變既有 state，回傳新物件（或明確的不可變更新）。
- `GameState` 必須可序列化（JSON），方便存檔、測試夾具與 QA 重現。
- 公開型別與契約集中在 `src/engine/types.ts`；公開入口在 `src/engine/index.ts`。變更契約前需通知前端。

## 前端

- React 讀取 `GameState` 並渲染 HUD、事件與行動。
- 使用者操作對應為 `GameAction`，呼叫 `step` 後以回傳狀態更新畫面。
- 遊戲規則與數值計算不得寫在 UI 元件裡。

## 測試

- 單元測試：Vitest，以引擎為主，放在 `src/**/*.test.ts`。
- 端對端：Playwright，放在 `tests/e2e/`。
- 建置：`npm run build`（`tsc -b` + Vite）。

## 目錄

- `src/engine/` — 引擎
- `src/ui/` — 遊戲 UI
- `src/App.tsx` — 應用入口占位，之後改為掛載 UI
- `docs/` — 專案文件
