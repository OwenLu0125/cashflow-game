/**
 * Deterministic sample states for UI development and tests. All three are
 * produced by real engine actions (no hand-edited state), so they are always
 * consistent with the rules and config.
 */
import { dispatch, newGame } from './engine.ts'
import { availableActions } from './selectors.ts'
import type { GameAction, GameState } from './types.ts'

function must(s: GameState, a: GameAction): GameState {
  const r = dispatch(s, a)
  if (r.error) throw new Error(`fixture build failed: ${r.error.code} ${r.error.message}`)
  return r.state
}

/** Simple greedy play used only to build fixtures: buy the best net gain, then end the month. */
export function fixtureGreedyMonth(s: GameState, endTurn = true): GameState {
  if (s.phase === 'event') {
    const opt = availableActions(s).eventOptions.find((o) => o.enabled)!
    s = must(s, { type: 'RESOLVE_EVENT', turn: s.turn, optionId: opt.id })
  }
  for (let i = 0; i < 3; i++) {
    const best = availableActions(s).offers
      .filter((o) => o.enabled)
      .map((o) => ({ o, gain: o.passiveAfter - o.passiveBefore - (o.totalExpenseAfter - o.totalExpenseBefore) }))
      .filter((x) => x.gain > 0)
      .sort((a, b) => b.gain - a.gain)[0]
    if (!best) break
    s = must(s, { type: 'BUY_OFFER', turn: s.turn, offerIndex: best.o.offerIndex })
  }
  return endTurn ? must(s, { type: 'END_TURN', turn: s.turn }) : s
}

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
function buildOneTurnBeforeWin(): GameState {
  let s = newGame('fixture-win-91', { professionId: 'rider' })
  while (s.status.kind === 'playing') {
    const ready = fixtureGreedyMonth(s, false)
    if (ready.winStreak === 1) {
      const r = dispatch(ready, { type: 'END_TURN', turn: ready.turn })
      if (!r.error && r.state.status.kind === 'won') return ready
    }
    s = must(ready, { type: 'END_TURN', turn: ready.turn })
  }
  throw new Error('oneTurnBeforeWinFixture: seed no longer reaches a win — re-run the seed search after config changes')
}

/** Month 1, nurse, fixed first-month market, phase 'action'. */
export const newGameFixture: GameState = deepFreeze(newGame('fixture-new', { professionId: 'nurse' }))
/** Month 11 after 10 greedy months (nurse). */
export const midGameFixture: GameState = deepFreeze(buildMid())
/** winStreak = 1, phase 'action'; dispatching END_TURN now wins. */
export const oneTurnBeforeWinFixture: GameState = deepFreeze(buildOneTurnBeforeWin())
