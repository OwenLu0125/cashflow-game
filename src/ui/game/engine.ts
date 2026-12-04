/**
 * THE ONE-FILE ENGINE SWAP POINT.
 *
 * Every UI module imports game logic from here and only here. Today it points at
 * the temporary mock in `src/ui/mock/`. When 引擎 Agent's `src/engine` exports the
 * same surface, replace these re-exports with `from '../../engine/index.ts'`.
 */
export {
  CAREERS,
  LOAN_STEP,
  createGame,
  step,
  selectBankLoan,
  selectCanDispatch,
  selectCurrentMonth,
  selectFreedomProgressBp,
  selectLiabilityPayments,
  selectLivingExpenses,
  selectLoanHeadroom,
  selectMonthlyCashflow,
  selectNetWorth,
  selectPassiveIncome,
  selectTotalExpenses,
  selectTotalIncome,
  selectWinStreakTarget,
} from '../mock/mockEngine.ts'
export { SCENARIOS, loadScenario } from '../mock/fixtures.ts'
export type { ScenarioId } from '../mock/fixtures.ts'
export type * from './types.ts'
