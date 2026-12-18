# Cashflow Quest

原創單人財務策略網頁遊戲。經典局要在 24 個月內，讓基準被動收入連續兩個月達到總支出。

本倉庫 GitHub 名稱為 [`OwenLu0125/cashflow-game`](https://github.com/OwenLu0125/cashflow-game)（見 `docs/DECISIONS.md` D-001）。

## 現金流劇場

三篇各有十幕，封面可以看 30 秒宣傳片或用「選集」切換故事。每篇的決定分開存放在瀏覽器。關鍵合約可用「快轉試算」比較不同時間的回報。結局會重算另一份合約，若後續資金不足則顯示最後能公平比較的那一幕。

| 劇名 | 遊戲 | 影片 | 核心抉擇 |
| --- | --- | --- | --- |
| 今天不開店 | [早餐攤](https://owenlu0125.github.io/cashflow-game/dawn/) | [MP4](public/films/dawn.mp4) | 把收入換成產能，或留下現金 |
| 最後一公里 | [車隊](https://owenlu0125.github.io/cashflow-game/relay/) | [MP4](public/films/relay.mp4) | 以股權換取跨區的速度 |
| 副歌八秒 | [錄音室](https://owenlu0125.github.io/cashflow-game/echo/) | [MP4](public/films/echo.mp4) | 一次買斷、代理發行或自留版稅 |

用 `npm run dev` 分別開啟 `/dawn/`、`/relay/`、`/echo/`。正式建置使用 `PAGES_BASE=/cashflow-game/ npm run build`。既有 MP4 可直接部署。若要重製影片，先以 5188 埠啟動本機遊戲，執行 `python scripts/theatre/score.py`，再執行 `node scripts/theatre/trailers.mjs`，可在指令末尾加上單一篇名代碼。製片需要 NumPy、FFmpeg、Chromium 及 Noto Sans / Serif CJK 字型。

## 新手教學

經典局和《惡意收購》的封面都有「新手教學」捷徑。從「設定」可隨時重開引導式教學，或選說明式教學查規則。引導會在遊戲畫面上亮起下一個要點的按鈕，其他區域變暗。練習中可以退回上一步、重來或離開，試試不同的選擇，不會更改正式存檔。關閉封面捷徑後，仍可從設定進入。

## 惡意收購

[開啟商戰復仇篇](https://owenlu0125.github.io/cashflow-game/revenge/) · 從外送員到董事長，爭奪周家四大產業。進度與經典局分開儲存。

本機開發時直接開啟 `/revenge/`。一般建置包含五個入口。只更新商戰復仇篇時，執行 `PAGES_BASE=/cashflow-game/ npm run build -- --mode revenge`，僅將產生的 `dist/revenge/` 發布到 `gh-pages` 的 `revenge/` 下。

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
