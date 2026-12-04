/**
 * Deterministic sample states for UI development and tests.
 * newGameFixture and midGameFixture are produced purely by engine actions.
 * oneTurnBeforeWinFixture starts from newGame and injects 12 all-cash
 * 網拍副業 assets (no mortgages) plus winStreak = 1 — verified by tests to win
 * on the next settlement.
 */
import { DEFAULT_CONFIG } from './config/index.ts'
import { dispatch, newGame } from './engine.ts'
import { opportunityChoices } from './selectors.ts'
import type { GameAction, GameState } from './types.ts'

function must(state: GameState, action: GameAction): GameState {
  const r = dispatch(state, action, DEFAULT_CONFIG)
  if (r.error) throw new Error(`fixture build failed: ${r.error.code} ${r.error.message}`)
  return r.state
}

/** Play one turn: draw, default event option, buy if possible else first option, settle. */
function playGreedyTurn(s: GameState): GameState {
  s = must(s, { type: 'DRAW_CARDS', turn: s.turn })
  const ev = s.hand.event!.options[0].id
  const ops = opportunityChoices(s)
  const op = (ops.find((c) => c.id === 'buy' && c.enabled && c.passiveIncomeDelta > c.expenseDelta) ?? ops.find((c) => c.id === 'pass') ?? ops[0]).id
  s = must(s, { type: 'CHOOSE', turn: s.turn, eventOptionId: ev, opportunityOptionId: op })
  return must(s, { type: 'SETTLE', turn: s.turn })
}

const deepFreeze = <T>(o: T): T => {
  if (o && typeof o === 'object') {
    Object.freeze(o)
    for (const v of Object.values(o)) deepFreeze(v)
  }
  return o
}

function buildNew(): GameState {
  return newGame('fixture-new', { professionId: 'engineer' })
}

function buildMid(): GameState {
  let s = newGame('fixture-mid', { professionId: 'engineer' })
  for (let i = 0; i < 8; i++) s = playGreedyTurn(s)
  return s
}

/**
 * winStreak = 1, phase 'draw', and passive income exceeds total expenses by a
 * margin larger than any single PLACEHOLDER event can add, so the next
 * settlement (with default choices) wins.
 */
function buildOneTurnBeforeWin(): GameState {
  const s = structuredClone(newGame('fixture-near-win', { professionId: 'teacher' }))
  const income = (id: string, name: string, monthly: number, n: number) => ({
    id, templateId: name, kind: 'business' as const, name, purchasePrice: 3_000_00,
    downPayment: 3_000_00, monthlyIncome: monthly, loanId: null, acquiredTurn: n,
  })
  s.assets = Array.from({ length: 12 }, (_, i) => income(`A${100 + i}`, '網拍副業', 220_00, i + 1))
  s.nextId = 200
  s.turn = 13
  s.cash = 5_000_00
  s.winStreak = 1
  s.lastSettlement = null
  return s
}

export const newGameFixture: GameState = deepFreeze(buildNew())
export const midGameFixture: GameState = deepFreeze(buildMid())
export const oneTurnBeforeWinFixture: GameState = deepFreeze(buildOneTurnBeforeWin())
