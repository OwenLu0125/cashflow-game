/**
 * THE ONE-FILE ENGINE SWAP POINT.
 *
 * Every UI module imports game logic from here and only here. Today it points at the
 * temporary mock in `src/ui/mock/`. When 引擎 Agent's `src/engine` exports the same
 * surface, replace these re-exports with `from '../../engine/index.ts'` (and map any
 * naming differences here, e.g. engine `status` / `phase` shapes).
 */
export {
  BOARD_SLOTS,
  LOAN_STEP,
  MAX_TURNS,
  PROFESSIONS,
  WIN_STREAK,
  cardById,
  createGame,
  eventById,
  selectBuyPreview,
  selectCanDispatch,
  selectCreditHeadroom,
  selectCreditLimit,
  selectDebt,
  selectEscapeProgressBp,
  selectProfession,
  selectRepayableLoans,
  selectRerollCost,
  selectSellPreview,
  selectSettlementPreview,
  step,
} from '../mock/mockEngine.ts'
export { SCENARIOS, loadScenario } from '../mock/fixtures.ts'
export type { ScenarioId } from '../mock/fixtures.ts'
export type * from './types.ts'
