/** Helpers to build fixtures by playing real engine actions (import-safe: no top-level work). */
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

/** Returns the first winStreak=1 state where END_TURN wins, or null. */
export function findOneTurnBeforeWin(seed: string, professionId: string): GameState | null {
  let s = newGame(seed, { professionId })
  while (s.status.kind === 'playing') {
    const ready = fixtureGreedyMonth(s, false)
    if (ready.winStreak === 1) {
      const r = dispatch(ready, { type: 'END_TURN', turn: ready.turn })
      if (!r.error && r.state.status.kind === 'won') return ready
    }
    s = must(ready, { type: 'END_TURN', turn: ready.turn })
  }
  return null
}

