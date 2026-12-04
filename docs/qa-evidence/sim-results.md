# QA 獨立模擬結果（1000 局 / 職業 / 策略）

產生方式：`node tests/qa/sim.report.ts 1000`（只用引擎公開 API，策略為 QA 自行實作）。

| 策略 | 職業 | 局數 | 勝率 | 勝 | timeout | bankrupt | 勝利月份（平均 / 中位） | 平均結束月 | 最高現金 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| endTurnOnly | nurse | 1000 | 0.0% | 0 | 1000 | 0 | — | 24.0 | 73,690 |
| endTurnOnly | rider | 1000 | 0.0% | 0 | 1000 | 0 | — | 24.0 | 40,700 |
| endTurnOnly | engineer | 1000 | 0.0% | 0 | 1000 | 0 | — | 24.0 | 110,510 |
| endTurnOnlyFirst | nurse | 1000 | 0.0% | 0 | 1000 | 0 | — | 24.0 | 78,930 |
| endTurnOnlyFirst | rider | 1000 | 0.0% | 0 | 1000 | 0 | — | 24.0 | 41,380 |
| endTurnOnlyFirst | engineer | 1000 | 0.0% | 0 | 1000 | 0 | — | 24.0 | 105,450 |
| randomBal6 | nurse | 1000 | 12.0% | 120 | 880 | 0 | 19.9 / 20 | 23.5 | 69,826 |
| randomBal6 | rider | 1000 | 19.3% | 193 | 807 | 0 | 21.2 / 22 | 23.5 | 39,645 |
| randomBal6 | engineer | 1000 | 6.4% | 64 | 936 | 0 | 20.2 / 21 | 23.8 | 113,571 |
| randomLegal | nurse | 1000 | 1.2% | 12 | 988 | 0 | 20.4 / 21 | 24.0 | 87,727 |
| randomLegal | rider | 1000 | 1.5% | 15 | 985 | 0 | 20.7 / 21 | 24.0 | 57,285 |
| randomLegal | engineer | 1000 | 0.6% | 6 | 994 | 0 | 19.2 / 19 | 24.0 | 117,802 |
| reasonable | nurse | 1000 | 100.0% | 1000 | 0 | 0 | 15.2 / 15 | 15.2 | 35,447 |
| reasonable | rider | 1000 | 93.8% | 938 | 62 | 0 | 18.7 / 19 | 19.1 | 22,265 |
| reasonable | engineer | 1000 | 100.0% | 1000 | 0 | 0 | 12.8 / 13 | 12.8 | 47,618 |
| arbitrage | nurse | 1000 | 88.0% | 880 | 120 | 0 | 17.1 / 17 | 17.9 | 71,244 |
| arbitrage | rider | 1000 | 75.1% | 751 | 249 | 0 | 19.3 / 19 | 20.5 | 37,114 |
| arbitrage | engineer | 1000 | 87.8% | 878 | 122 | 0 | 16.3 / 16 | 17.2 | 103,260 |
| reckless | nurse | 1000 | 0.0% | 0 | 1000 | 0 | — | 24.0 | 9,937 |
| reckless | rider | 1000 | 0.0% | 0 | 973 | 27 | — | 23.6 | 6,616 |
| reckless | engineer | 1000 | 0.0% | 0 | 1000 | 0 | — | 24.0 | 13,766 |

三職業平均勝率：
- endTurnOnly: 0.0%（bankrupt 合計 0）
- endTurnOnlyFirst: 0.0%（bankrupt 合計 0）
- randomBal6: 12.6%（bankrupt 合計 0）
- randomLegal: 1.1%（bankrupt 合計 0）
- reasonable: 97.9%（bankrupt 合計 0）
- arbitrage: 83.6%（bankrupt 合計 0）
- reckless: 0.0%（bankrupt 合計 27）
