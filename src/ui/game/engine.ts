/**
 * THE ONE-FILE ENGINE SWAP POINT.
 *
 * Every UI module imports game logic from here and only here. Today it re-exports the
 * temporary mock in `src/ui/mock/` under engine-v0-style names (newGame / dispatch / step,
 * plain selector names, UPPER_SNAKE actions with `turn`, `status` union). When 引擎 Agent's
 * `src/engine` implements the Sprint 1 market/board loop, point these at '../../engine/index.ts'
 * and map any remaining differences here — components do not change.
 */
export {
  BOARD_SLOTS,
  LOAN_STEP,
  MAX_TURNS,
  PROFESSIONS,
  WIN_STREAK,
  cardById,
  eventById,
  loanInterest,
  newGame,
  dispatch,
  step,
  selectBaselinePassive as baselinePassiveIncome,
  selectBuyPreview as buyPreview,
  selectCanDispatch as canDispatch,
  selectCreditHeadroom as maxBorrow,
  selectCreditLimit as creditLimit,
  selectDebt as liabilities,
  selectEscapeProgressBp as escapeProgressBps,
  selectExpenses as livingExpenses,
  selectInterest as loanPayments,
  selectPassive as passiveIncome,
  selectProfession as profession,
  selectRepayableLoans as repayableLoans,
  selectRerollCost as rerollCost,
  selectSellPreview as sellPreview,
  selectSettlementPreview as settlementPreview,
  selectTotalExpense as totalExpenses,
} from '../mock/mockEngine.ts'
export { SCENARIOS, loadScenario, midGameFixture, newGameFixture, oneTurnBeforeWinFixture } from '../mock/fixtures.ts'
export type { ScenarioId } from '../mock/fixtures.ts'
export type * from './types.ts'

/** Minor units per displayed unit. Mock uses integer 元 (BALANCE.md) → 1; engine v0 uses cents → 100. */
export const MINOR_PER_MAJOR = 1
