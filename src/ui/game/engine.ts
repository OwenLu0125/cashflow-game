/**
 * The ONLY UI module that imports `src/engine`. Everything else in src/ui goes through
 * here (runtime) or `./types.ts` (view models). Engine public API: src/engine/README.md.
 */
import { SCHEMA_VERSION } from '../../engine/index.ts'
import type { GameState } from '../../engine/index.ts'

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
  nearBankruptFixture,
  newGameFixture,
  oneTurnBeforeWinFixture,
  passiveBreakdown,
  passiveIncome,
  previewBuy,
  previewSettlement,
  saleProceeds,
  salePrice,
  settlementBreakdown,
  step,
  totalDebt,
} from '../../engine/index.ts'
export type {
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
  ProfessionDef,
  MultiplierStep,
} from '../../engine/index.ts'
export type * from './types.ts'

/** Engine Money is integer 元 (README "Units"), displayed as-is. */
export const MINOR_PER_MAJOR = 1

// TODO(engine CQ-012): replace with engine serialize/deserialize
type LoadResult =
  | { ok: true; state: GameState }
  | { ok: false; reason: 'parse' | 'schema_version' | 'invalid'; message: string }

export function serialize(state: GameState): string {
  return JSON.stringify(state)
}

export function deserialize(json: string): LoadResult {
  let state: unknown
  try {
    state = JSON.parse(json)
  } catch {
    return { ok: false, reason: 'parse', message: 'Save is not valid JSON' }
  }
  if (!isRecord(state)) return { ok: false, reason: 'invalid', message: 'Save must be an object' }
  if (state.schemaVersion !== SCHEMA_VERSION) {
    return { ok: false, reason: 'schema_version', message: 'Unsupported save schemaVersion' }
  }

  const { status, market } = state
  if (typeof state.seed !== 'string' || !Number.isSafeInteger(state.turn) || !Number.isSafeInteger(state.cash) ||
    !isRecord(status) || (status.kind !== 'playing' && status.kind !== 'won' && status.kind !== 'lost') ||
    !isRecord(market) || !Array.isArray(market.offers) ||
    !['rng', 'profession', 'cycle'].every((key) => isRecord(state[key])) ||
    !['board', 'loans', 'expenseItems', 'pendingPayouts', 'log', 'processedRequestIds'].every((key) => Array.isArray(state[key]))) {
    return { ok: false, reason: 'invalid', message: 'Invalid game state structure' }
  }
  return { ok: true, state: state as unknown as GameState }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
