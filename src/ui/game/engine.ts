/**
 * The ONLY UI module that imports `src/engine`. Everything else in src/ui goes through
 * here (runtime) or `./types.ts` (view models). Engine public API: src/engine/README.md.
 */
export {
  DEFAULT_CONFIG,
  revenge,
  archetypeOutcome,
  availableActions,
  baselinePassiveIncome,
  cardDef,
  classifyArchetype,
  createGame,
  creditLimit,
  deserialize,
  dispatch,
  escapeProgress,
  loanInterest,
  midGameFixture,
  nearBankruptFixture,
  newGameFixture,
  oneTurnBeforeWinFixture,
  passiveBreakdown,
  passiveIncome,
  previewBuy,
  previewSettlement,
  saleProceeds,
  salePrice,
  serialize,
  settlementBreakdown,
  step,
  totalDebt,
} from '../../engine/index.ts'
export type {
  ArchetypeId,
  GameAction,
  GameState,
  CardTag,
  Cycle,
  EngineError,
  EventCardDef,
  EventEffect,
  GamePhase,
  GameStatus,
  Money,
  OpportunityCardDef,
  Outcome,
  ProfessionDef,
  MultiplierStep,
} from '../../engine/index.ts'
export type * from './types.ts'

/** Engine Money is integer 元 (README "Units"), displayed as-is. */
export const MINOR_PER_MAJOR = 1
