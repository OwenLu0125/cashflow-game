/**
 * Deterministic sample states for UI development and tests. All three are
 * produced by real engine actions (no hand-edited state), so they are always
 * consistent with the rules and config.
 */
import { newGame } from './engine.ts'
import { findOneTurnBeforeBankrupt, findOneTurnBeforeWin, fixtureGreedyMonth } from './fixtures-core.ts'
import type { GameState } from './types.ts'

const deepFreeze = <T>(o: T): T => {
  if (o && typeof o === 'object') {
    Object.freeze(o)
    for (const v of Object.values(o)) deepFreeze(v)
  }
  return o
}

function buildMid(): GameState {
  let s = newGame('fixture-mid', { professionId: 'nurse' })
  for (let i = 0; i < 10; i++) s = fixtureGreedyMonth(s)
  return s
}

/**
 * Replays seed 'fixture-win-91' (rider) with the fixture greedy policy until
 * the first state with winStreak = 1 where END_TURN wins. The seed was found
 * by a seeded search (see fixtures.test.ts); replay keeps import cheap.
 */
export const WIN_FIXTURE_SEED = { seed: 'fixture-win-130', professionId: 'rider' }

function buildOneTurnBeforeWin(): GameState {
  const found = findOneTurnBeforeWin(WIN_FIXTURE_SEED.seed, WIN_FIXTURE_SEED.professionId)
  if (found) return found
  throw new Error('oneTurnBeforeWinFixture: seed no longer reaches a win — run src/engine/scripts/find-win-fixture.ts and update WIN_FIXTURE_SEED')
}

export const BANKRUPT_FIXTURE_SEED = { seed: 'fixture-bk-3', professionId: 'rider' }

function buildNearBankrupt(): GameState {
  const found = findOneTurnBeforeBankrupt(BANKRUPT_FIXTURE_SEED.seed, BANKRUPT_FIXTURE_SEED.professionId)
  if (found) return found
  throw new Error('nearBankruptFixture: seed no longer reaches bankruptcy — run src/engine/scripts/find-bankrupt-fixture.ts and update BANKRUPT_FIXTURE_SEED')
}

/** Month 1, nurse, fixed first-month market, phase 'action'. */
export const newGameFixture: GameState = deepFreeze(newGame('fixture-new', { professionId: 'nurse' }))
/** Month 11 after 10 greedy months (nurse). */
export const midGameFixture: GameState = deepFreeze(buildMid())
/** winStreak = 1, phase 'action'; dispatching END_TURN now wins. */
export const oneTurnBeforeWinFixture: GameState = deepFreeze(buildOneTurnBeforeWin())
/**
 * Rider, month 12, phase 'action', fully leveraged with this month's bad event
 * (E04, −1,300) already drawn: dispatching END_TURN ends the game as
 * `lost / bankrupt`. Built from real engine actions.
 */
export const nearBankruptFixture: GameState = deepFreeze(buildNearBankrupt())
