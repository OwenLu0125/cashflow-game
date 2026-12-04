# Cashflow Quest

原創單人財務策略網頁遊戲。目標是「脫離老鼠賽跑」：被動收入大於支出即勝利；現金耗盡且無法償債則破產。

本倉庫 GitHub 名稱為 [`OwenLu0125/cashflow-game`](https://github.com/OwenLu0125/cashflow-game)（見 `docs/DECISIONS.md` D-001）。

## 開發

```bash
npm install
npm run dev      # 本機開發
npm run build    # 型別檢查與建置
npm test         # Vitest 單元測試
npm run lint     # ESLint
npm run e2e      # Playwright（需先執行 npx playwright install）
```

協作規則見 `AGENTS.md`，本輪計畫見 `PLAN.md`。
