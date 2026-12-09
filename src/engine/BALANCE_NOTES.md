# Engine balance notes (simulation output)

Owner: 引擎 Agent. These are measurements, not design decisions. The numbers source is `docs/BALANCE.md` (設計 Agent), copied into `src/engine/config/` (`CONFIG_VERSION = sprint1-balance-2026-12-05`).

## How to reproduce
```
node --experimental-strip-types src/engine/scripts/run-sim.ts 1000
```
Seeds are `sim-0 … sim-999` per profession, and policy randomness uses its own seeded stream. I ran it twice and the output was byte-identical (B-1). Runtime is about 40 s.

## Policies (`src/engine/sim.ts`)
- **reasonable** (BALANCE §6): up to 3 buys a month, each the best (Δpassive − ΔtotalExpense) > 0. When the board is full it sells the weakest card if the new card is better. No loans, no reroll. For events: E09 picks whichever is cheaper over the remaining months; E10 invests only when cash ≥ 3,000; E11 accepts.
- **random** (BALANCE §6): 50 % a month buys a random affordable offer. When the board is full it sells a random card first. No loans; random event choices.
- **endTurnOnly**: never acts. For choice events it declines (B) where possible; for E09 it takes A.
- **arbitrage + max leverage**: in recession it buys the lowest-down-payment, most expensive offer and borrows personal loans for the down payment up to the credit limit. In boom it sells every asset whose sale price is above its purchase price. Otherwise it plays like reasonable.

## Results after Sprint 1 rebalance (`CONFIG_VERSION = sprint1-rebalance-2026-12-05`, = PR #10 @ 8b2f15c)

Measured 2026-12-09, 1,000 games per profession per policy (`node --experimental-strip-types src/engine/scripts/run-sim.ts 1000`, seeds `sim-0…sim-999`). `bankrupt` is a count out of 1,000.

| policy | profession | win % | timeout | bankrupt | avg turns | avg win turn | max cash | max net worth | avg final NW |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| reasonable | nurse | 42.8% | 441 | 131 | 20.16 | 20.34 | 24839 | 39746 | 19357 |
| reasonable | rider | 49.4% | 286 | 220 | 17.89 | 18.75 | 19973 | 33597 | 13014 |
| reasonable | engineer | 41.2% | 520 | 68 | 21.65 | 20.86 | 31577 | 50492 | 24228 |
| random | nurse | 3.7% | 801 | 162 | 21.79 | 21.70 | 34423 | 42470 | 15020 |
| random | rider | 8.9% | 663 | 248 | 20.27 | 20.97 | 33238 | 42088 | 11194 |
| random | engineer | 3.0% | 862 | 108 | 22.63 | 22.13 | 42029 | 55296 | 18477 |
| endTurnOnly | nurse | 0.0% | 729 | 271 | 22.01 | — | 25620 | 25620 | 3612 |
| endTurnOnly | rider | 0.0% | 658 | 342 | 20.39 | — | 24920 | 24920 | 3616 |
| endTurnOnly | engineer | 0.0% | 788 | 212 | 22.50 | — | 28300 | 28300 | 4921 |
| arbitrage | nurse | 43.7% | 419 | 144 | 19.48 | 19.49 | 23380 | 37904 | 18865 |
| arbitrage | rider | 51.9% | 250 | 231 | 17.34 | 18.35 | 18808 | 32069 | 12636 |
| arbitrage | engineer | 44.1% | 485 | 74 | 21.32 | 20.60 | 36922 | 50492 | 24763 |

Averaged over the three professions (win % / bankrupt %): reasonable **44.5 / 14.0**; random 5.2 / 17.3; endTurnOnly 0.0 / 27.5; arbitrage 46.6 / 15.0.

### D-006 gate: **PASS** (approved by producer)
| check | threshold | measured | status |
| --- | --- | --- | --- |
| reasonable avg win | 40–55 % | 44.5 % | ✅ |
| reasonable avg bankruptcy | 10–20 % | 14.0 % | ✅ |
| rider reasonable bankruptcy | ≤ 22 % | **22.0 %** (220/1000) | ✅ on the cap |
| random win, any profession | ≤ 15 % | max 8.9 % (rider) | ✅ |
| endTurnOnly win | 0 % | 0 % | ✅ |
| avg winning month (reasonable) | 18–21 | 20.3 / 18.8 / 20.9 | ✅ |

Versus designer numbers (BALANCE §7 @ 8b2f15c, engine sim): reasonable nurse 43/13, rider 49/22, engineer 41/7, avg 44/14. Engine measured 42.8/13.1, 49.4/22.0, 41.2/6.8, avg 44.5/14.0 — matches within rounding (≤ 0.5 pt).

### Known deviations (Sprint 1, accepted)
- Rider reasonable bankruptcy **22.0 %**, exactly at the producer cap ≤ 22 %.
- Engineer reasonable bankruptcy ~**7 %** (below the 10–20 % per-profession ideal; three-profession average 14 % is in range).
- QA greedy engineer win rate ~**67 %** (slightly above the 55–65 % secondary target; QA greedy average 63 % meets it).

### Fixtures under the rebalanced config
- `WIN_FIXTURE_SEED = fixture-win-130` (rider; `oneTurnBeforeWinFixture`, winStreak 1, `END_TURN` wins).
- `nearBankruptFixture` = seed `fixture-bk-3` (rider, month 12, E04 −1,300 drawn; `END_TURN` ends `lost/bankrupt`).

## Previous results (pre-rebalance, v0 config)

| policy | profession | win % | timeout | bankrupt | avg turns | avg win turn | max cash | max net worth | avg final NW |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| reasonable | nurse | 87.7% | 123 | 0 | 18.84 | 18.12 | 57817 | 80580 | 45616 |
| reasonable | rider | 64.6% | 354 | 0 | 21.61 | 20.29 | 32913 | 53871 | 31328 |
| reasonable | engineer | 84.7% | 153 | 0 | 17.32 | 16.11 | 93167 | 116745 | 62333 |
| random | nurse | 8.0% | 920 | 0 | 23.77 | 21.06 | 72120 | 87535 | 55827 |
| random | rider | 14.6% | 854 | 0 | 23.59 | 21.20 | 39939 | 54715 | 30186 |
| random | engineer | 3.0% | 970 | 0 | 23.92 | 21.43 | 112184 | 127724 | 83572 |
| endTurnOnly | nurse | 0.0% | 1000 | 0 | 24.00 | — | 70460 | 70460 | 39414 |
| endTurnOnly | rider | 0.0% | 1000 | 0 | 24.00 | — | 41340 | 41340 | 18492 |
| endTurnOnly | engineer | 0.0% | 1000 | 0 | 24.00 | — | 103700 | 103700 | 63605 |
| arbitrage | nurse | 76.6% | 234 | 0 | 19.23 | 17.78 | 74367 | 83545 | 46786 |
| arbitrage | rider | 62.5% | 375 | 0 | 21.52 | 20.04 | 44062 | 53400 | 31401 |
| arbitrage | engineer | 76.0% | 240 | 0 | 18.22 | 16.39 | 118039 | 128074 | 65549 |

Win % averaged over the three professions:
- reasonable **79.0 %**
- random **8.5 %**
- endTurnOnly **0.0 %**
- arbitrage **71.7 %**

## Against BALANCE §0
| # | Target | Measured | Status |
| --- | --- | --- | --- |
| B-1 | reproducible 1,000-game sims | identical across two runs | ✅ |
| B-2 | reasonable 40–55 % avg; each profession 20–70 % | **79.0 % avg**; nurse **87.7 %**, rider 64.6 %, engineer **84.7 %** | ❌ too easy |
| B-3 | endTurnOnly = 0 % | 0 / 3,000 | ✅ |
| B-4 | random < 15 % | 8.0 / 14.6 / 3.0 % (rider is at the edge) | ✅ (rider borderline) |
| B-5 | no money loop without advancing a month | seeded property test passes (300 games × 40 random actions); arbitrage is bounded | ✅ |
| B-6 | average win month 16–22 | reasonable 18.1 / 20.3 / 16.1 | ✅ |

## Findings for 設計 Agent
1. **Reasonable play wins far too often (79 %).** The engineer is *not* below 40 %: it is at 84.7 %, the second easiest. The +25 % digital bonus plus the highest salary is more than enough. The designer's rough Python model predicted ~45 %. That model had no cycles, events or replacement selling, but those don't explain the gap. The engine's reasonable bot is the §6 definition and can replace weak cards, which the rough model simplified.
2. **Bankruptcy never happened** in 12,000 games, under any policy including max leverage. Every profession has salary > expenses, so cash only grows when you do nothing. With 3× salary credit, emergency loans always cover shocks. The bankrupt ending is effectively unreachable.
3. **Arbitrage (boom/recession) doesn't diverge.** Maximum cash seen was 118,039 (engineer); the reasonable bot's was 93,167. Arbitrage wins *less* often than reasonable (71.7 % vs 79.0 %) because selling gives up the cashflow the win check needs. The ~14 %/cycle spread is a bounded strategy, not a loop. Within a month, net worth can never rise (B-5 test).
4. endTurnOnly finishes with lots of idle cash (nurse max 70,460). Frugal-only play isn't measured separately.
5. Levers the designer may consider (engine has **not** changed any numbers):
   - lower card cashflow (the opposite of the "+5 %" lever in §7)
   - raise expenses, or narrow the salary − expenses gap
   - fewer copies per card in the deck (see assumption A11)
   - 4 board slots instead of 5

## Engine assumptions that affect balance (pending 設計 Agent)
- A11: deck composition isn't specified in BALANCE.md. Each tier pile holds **2 copies** of each non-unique card and 1 of each unique (F1–F3) card. Override with `copies` on the card.
- A12: if the chosen tier's pile and its reshufflable discards are empty, the draw falls back to the other tiers (1 → 3).
- A13: discards from the current month are never reshuffled back that month.
- See the PR body for A1–A10 (event timing, credit limit timing, synergy order, etc.).
