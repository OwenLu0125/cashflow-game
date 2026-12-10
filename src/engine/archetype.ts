import { DEFAULT_CONFIG } from './config/index.ts'
import { countTag, passiveBreakdown } from './selectors.ts'
import type { GameConfig, GameState } from './types.ts'

export type ArchetypeId = 'blank' | 'leverage' | 'compound' | 'frugal' | 'landlord' | 'business' | 'mixed'
export type Outcome = 'won' | 'bankrupt' | 'timeout'

/** Ending archetypes in priority order (GAME_DESIGN §10). */
export function classifyArchetype(state: GameState, config: GameConfig = DEFAULT_CONFIG): ArchetypeId {
  if (state.board.length === 0) return 'blank'

  if (state.board.length >= 2) {
    let personal = 0
    let emergency = 0
    for (const loan of state.loans) {
      if (loan.kind === 'personal') personal += loan.principal
      if (loan.kind === 'emergency') emergency += loan.principal
    }
    if (personal > 0 || emergency >= state.salary) return 'leverage'
  }

  if (passiveBreakdown(state, config).mult >= 1200) return 'compound'
  if (countTag(state, 'frugal', config) >= 2) return 'frugal'

  const properties = countTag(state, 'property', config)
  if (properties >= 2 || (properties >= 1 && state.loans.some((loan) => loan.kind === 'asset' && loan.principal > 0))) {
    return 'landlord'
  }

  if (countTag(state, 'physical', config) + countTag(state, 'digital', config) >= 2) return 'business'
  return 'mixed'
}

export function archetypeOutcome(state: GameState): Outcome {
  const { status } = state
  if (status.kind === 'won') return 'won'
  if (status.kind === 'lost') return status.reason
  throw new Error('archetypeOutcome requires a finished game')
}
