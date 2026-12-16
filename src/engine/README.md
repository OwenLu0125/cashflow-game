# src/engine — Cashflow Quest engine (Sprint 1)

Pure TypeScript. No React / DOM / browser APIs. Rules: `docs/GAME_DESIGN.md`; numbers: `docs/BALANCE.md`, copied into `config/`.
Import everything from `src/engine/index.ts`. **These names are a stable public API** (QA tests in `tests/qa/` use them).

## Units
- `Money` = integer 元 (the game's smallest unit). Never fractional.
- Rates in integer bp (1/10000); multipliers in ‰ (1000 = ×1.000); percentages are named `...Pct`.
- One turn = one month; `maxTurns` = 24 (config).

## Lifecycle
```ts
createGame(seed: number | string, options?: { professionId?: 'nurse' | 'rider' | 'engineer'; config?: GameConfig }): GameState
newGame = createGame                     // alias
dispatch(state, action, config?): { state: GameState; error?: { code: EngineErrorCode; message: string } }
step(state, action, config?): GameState  // same ref when rejected
createGameStore(seed, options?): { getState(); dispatch(action); subscribe(listener) => unsubscribe }
```
`dispatch` never mutates its input. On error the returned `state` is the exact input object.

## Save / load

```ts
serialize(state: GameState): string
deserialize(json: string, config?: GameConfig, migrations?: typeof MIGRATIONS):
  { ok: true; state: GameState } |
  { ok: false; reason: 'parse' | 'schema_version' | 'invalid'; message: string }
```

`serialize` uses `JSON.stringify`. The engine never touches storage. The UI stores
the string. A successful load returns a fresh, mutable state, including for ended games.

The save includes all three RNG streams (`market`, `event`, and `cycle`), the
drawn event, market offers and draw and discard piles, and pending payouts.
Reloading and repeating the same action produces the same outcome.

The UI must call `serialize` on the state returned by `dispatch` after it
returns. `dispatch` applies each action atomically, including `END_TURN`
settlement, so every returned state is complete. Never save mid-animation or
from a partially applied preview.

`deserialize` treats all save data as untrusted and validates it before returning
a playable state.

`parse` means malformed JSON. `schema_version` means an object has a missing,
non-integer, newer, or unmigratable schema version. `invalid` means the save
has an invalid shape, with the offending field path in the message.

`MIGRATIONS[n]` upgrades a version-`n` save to version `n + 1`. The registry
starts empty. `migrate` applies its steps before validation. Tests can inject a
registry without changing the default.

A config version mismatch still loads with all saved values intact. Card and
profession tunables are looked up by ID at runtime, so their IDs must exist in
the supplied config, which defaults to `DEFAULT_CONFIG`.

## State machine
- `phase`: `'event'` (a choice event must be answered) → `'action'` (free actions) → `END_TURN` settles → next month starts automatically. `'ended'` after the game is over.
- `status`: `{ kind: 'playing' }` | `{ kind: 'won', turn }` | `{ kind: 'lost', turn, reason: 'timeout' | 'bankrupt' }`.
- Settlement (GAME_DESIGN §2): passive income from the board left → right (`+x` adds to mult, `×y` applies `floor(mult×y/1000)` immediately, then `floor(base×mult/1000)`); interest `ceil`; cash < 0 → emergency loans in 1,000 steps or bankrupt; win check uses **baseline** passive (all cycle factors 100 %, D-005) ≥ total expense for 2 consecutive turns; then timeout at month 24.

## Actions (`GameAction`; every action has `turn`, optional `requestId`)
| type | payload | phase |
| --- | --- | --- |
| `RESOLVE_EVENT` | `optionId` | event |
| `BUY_OFFER` | `offerIndex` | action |
| `SELL_ASSET` | `uid` (not in the month of purchase) | action |
| `REPLACE_ASSET` | `uid`, `offerIndex` | action |
| `MOVE_ASSET` | `uid`, `toIndex` | action |
| `TAKE_LOAN` | `amount` (multiple of 1,000, ≤ credit) | action |
| `REPAY_LOAN` | `loanId`, `amount` (multiple of 1,000 or the full principal, and ≤ cash) | action |
| `REROLL_MARKET` | — | action |
| `END_TURN` | — | action |

`availableActions().repayable[].maxRepay` is the largest amount `dispatch` will accept (CQ-002): full principal when cash covers it, otherwise the greatest 1,000-multiple that fits. It is computed by the same `maxRepayAmount` / `isValidRepayAmount` used to validate `REPAY_LOAN`. `loan.maxBorrow` likewise uses `isValidBorrowAmount`.

Idempotency: an action for another turn → `WRONG_TURN`; wrong step → `WRONG_PHASE`; a bought offer slot is `null`; a repeated `requestId` in the same turn → `DUPLICATE_REQUEST`. A repeated `END_TURN` can never settle twice.

## Selectors (all pure; `config` defaults to `DEFAULT_CONFIG`)
`passiveBreakdown, passiveIncome, baselinePassiveIncome, expenses, interest, totalExpense, totalDebt, creditLimit, availableCredit, maxBorrow, canBorrow, buyPricing, salePrice, saleProceeds, netWorth, escapeProgress, isWinConditionMet, previewSettlement, settlementBreakdown, previewBuy, previewReplace, rerollCost, availableActions, winStreak, isGameOver, cardDef`.

`buyDisabledReason`, `sellDisabledReason`, `eventOptionDisabledReason`, `rerollDisabledReason`, and `replaceDisabledReason` expose the validation rules used by dispatch.
The UI must show numbers from these (GAME_DESIGN §6), not compute its own.

`settlementBreakdown(state, config?)` returns `slots` in board order. Each slot includes the board index, card identifiers, `baseCashflow`, the running `subtotal`, `multBefore`, `multAfter`, and the ordered `multiplierSteps`. The UI can read `slots[i].multAfter` directly and drop the board-prefix workaround.

The result also includes `{ base, mult, passive, baselinePassive, salary, expenses, loanInterest, totalExpense, eventCash, pendingPayoutOptions, netCashflow }`. `pendingPayoutOptions` lists possible E10 payouts due this month. `netCashflow` excludes the random E10 payout and emergency loans.

## Why an action is unavailable

`availableActions` includes the current offers, owned assets and choice options even when their required phase is unavailable. An entry is enabled when its `disabledReason` is absent. Market rerolls use `canReroll` and `rerollDisabledReason`.

For a current-turn action with a fresh request ID, `REASON_TO_ERROR_CODE` maps the selector reason to the dispatch error.

| Reason | Dispatch error |
| --- | --- |
| `wrong_phase` | `WRONG_PHASE` |
| `game_over` | `GAME_OVER` |
| `not_found`, `bad_index` | `INVALID_ACTION` |
| `sold_out`, `unique_owned`, `same_month` | `NOT_ALLOWED` |
| `insufficient_cash` | `INSUFFICIENT_CASH` |
| `credit_limit` | `CREDIT_LIMIT` |
| `board_full` | `BOARD_FULL` |

Dispatch returns `GAME_OVER` for terminal states. Buy, sell, event, and replacement previews use `wrong_phase` there.

`REPLACE_ASSET` sells an older asset and buys the offer in one action. The new asset takes the sold asset's exact board slot, preserving the order of the other cards. The purchase uses cash after net sale proceeds and debt after paying off the sold asset's loan. `previewReplace(state, uid, offerIndex, config?)` uses that same slot to calculate multipliers and returns the prices and the before and after values for cash, passive income, total expense, and escape progress. It returns `null` for an unknown asset. For blocked replacements the after values equal the before values, and dispatch returns the input state.
```ts
classifyArchetype(state: GameState, config?: GameConfig): ArchetypeId
archetypeOutcome(state: GameState): Outcome
```

`classifyArchetype` reads the board, loans, and current salary. It uses the supplied config for card definitions and the passive multiplier. The first matching rule wins, in order from `blank` through `leverage`, `compound`, `frugal`, `landlord`, `business`, and finally `mixed`. The selectors are read-only and leave game balance and configuration untouched. `archetypeOutcome` returns `won`, `bankrupt`, or `timeout` from the final status and throws while the game is still playing. See [GAME_DESIGN §10](../../docs/GAME_DESIGN.md#10-結局流派判定sprint-2).

## Fixtures
`newGameFixture` (nurse, month 1), `midGameFixture` (nurse, month 11), `oneTurnBeforeWinFixture` (winStreak 1; `END_TURN` wins), `nearBankruptFixture` (rider, month 12; `END_TURN` ends `lost/bankrupt`). Deep-frozen; `structuredClone` before mutating.

## Tests
`npm test` (Vitest, `src/engine/__tests__`).
