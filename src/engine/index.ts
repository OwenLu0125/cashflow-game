/**
 * Public entry for the Cashflow Quest engine. UI imports only from here.
 */
export type * from './types.ts'
export { newGame, dispatch, step, createGameStore, SCHEMA_VERSION } from './engine.ts'
export type { GameStore, NewGameOptions } from './engine.ts'
export {
  passiveIncome,
  totalIncome,
  totalExpenses,
  loanPayments,
  cashflowPerTurn,
  netWorth,
  canBorrow,
  maxBorrow,
  bankDebt,
  availableActions,
  winStreak,
  isWinConditionMet,
  financialStatement,
  eventChoices,
  opportunityChoices,
} from './selectors.ts'
export { DEFAULT_CONFIG, validateConfig } from './config/index.ts'
export { MINOR_PER_MAJOR, major, formatMoney, loanInterest } from './money.ts'
export { seedToRngState, nextUint32, nextInt } from './rng.ts'
export { newGameFixture, midGameFixture, oneTurnBeforeWinFixture } from './fixtures.ts'
