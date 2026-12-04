/**
 * The ONLY UI module that imports `src/engine`. Everything else in src/ui goes through
 * here (runtime) or `./types.ts` (view models). Engine public API: src/engine/README.md.
 */
export {
  DEFAULT_CONFIG,
  availableActions,
  baselinePassiveIncome,
  cardDef,
  createGame,
  creditLimit,
  dispatch,
  escapeProgress,
  loanInterest,
  midGameFixture,
  newGameFixture,
  oneTurnBeforeWinFixture,
  passiveBreakdown,
  passiveIncome,
  previewBuy,
  previewSettlement,
  saleProceeds,
  salePrice,
  step,
  totalDebt,
} from '../../engine/index.ts'
export type {
  GameAction,
  GameState,
  EngineError,
  EventCardDef,
  EventEffect,
  OpportunityCardDef,
  ProfessionDef,
} from '../../engine/index.ts'
export type * from './types.ts'

/** Engine Money is integer 元 (README "Units"), displayed as-is. */
export const MINOR_PER_MAJOR = 1
