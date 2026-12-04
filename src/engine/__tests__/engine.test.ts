import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from '../config/index.ts'
import { createGameStore, dispatch, newGame, step } from '../engine.ts'
import { endTurnOnlyPolicy, heuristicPolicy, playGame, simulate } from '../sim.ts'
import {
  availableActions,
  bankDebt,
  bankLoan,
  canBorrow,
  financialStatement,
  isWinConditionMet,
  netWorth,
  passiveIncome,
  totalExpenses,
} from '../selectors.ts'
import type { GameConfig, GameState, OpportunityCard } from '../types.ts'
import { allIntegers, defaultTurn, ok } from './helpers.ts'

/** Config whose decks contain only the given cards (deterministic draws). */
function onlyCards(opportunity: OpportunityCard[], over: Partial<GameConfig> = {}): GameConfig {
  return {
    ...DEFAULT_CONFIG,
    version: 'test',
    eventCards: [DEFAULT_CONFIG.eventCards.find((c) => c.id === 'ev_quiet')!],
    opportunityCards: opportunity,
    ...over,
  }
}
const card = (id: string) => DEFAULT_CONFIG.opportunityCards.find((c) => c.id === id)!
/** Give a state enough cash for any test purchase. */
const rich = (s: GameState): GameState => ({ ...s, cash: 50_000_00 })

describe('newGame', () => {
  it('is deterministic and JSON-serializable', () => {
    const a = newGame('seed-1')
    expect(newGame('seed-1')).toEqual(a)
    expect(JSON.parse(JSON.stringify(a))).toEqual(a)
    expect(a.turn).toBe(1)
    expect(a.phase).toBe('draw')
    expect(a.status).toEqual({ kind: 'playing' })
    expect(passiveIncome(a)).toBe(0)
    expect(a.rules.maxTurns).toBe(24)
  })
  it('stores only integer money/numbers', () => {
    expect(allIntegers(newGame('x'))).toEqual([])
  })
})

describe('determinism', () => {
  it('same seed + same actions → identical states', () => {
    const run = () => {
      const r = playGame('det-42', heuristicPolicy)
      return r.finalState
    }
    expect(run()).toEqual(run())
  })
  it('every state stays integer-only through a full game', () => {
    let s = newGame('ints', { professionId: 'nurse' })
    while (s.status.kind === 'playing') {
      s = defaultTurn(s)
      expect(allIntegers(s)).toEqual([])
    }
  })
})

describe('immutability & phase machine', () => {
  it('dispatch never mutates its input', () => {
    const s0 = newGame('imm')
    const snapshot = structuredClone(s0)
    const s1 = ok(s0, { type: 'DRAW_CARDS', turn: 1 })
    expect(s0).toEqual(snapshot)
    expect(s1).not.toBe(s0)
    expect(s1.phase).toBe('choose')
  })
  it('rejects actions in the wrong phase/turn and returns the same state ref', () => {
    const s0 = newGame('phase')
    for (const a of [
      { type: 'SETTLE', turn: 1 } as const,
      { type: 'CHOOSE', turn: 1, eventOptionId: 'ok', opportunityOptionId: 'pass' } as const,
      { type: 'DRAW_CARDS', turn: 2 } as const,
    ]) {
      const r = dispatch(s0, a)
      expect(r.error).toBeDefined()
      expect(r.state).toBe(s0)
    }
    expect(dispatch(s0, { type: 'SETTLE', turn: 1 }).error?.code).toBe('WRONG_PHASE')
    expect(dispatch(s0, { type: 'DRAW_CARDS', turn: 2 }).error?.code).toBe('WRONG_TURN')
    expect(step(s0, { type: 'SETTLE', turn: 1 })).toBe(s0)
  })
})

describe('idempotency', () => {
  it('a duplicated SETTLE never settles twice', () => {
    let s = newGame('dup-settle')
    s = ok(s, { type: 'DRAW_CARDS', turn: 1 })
    const av = availableActions(s)
    s = ok(s, { type: 'CHOOSE', turn: 1, eventOptionId: av.eventOptions[0].id, opportunityOptionId: av.opportunityOptions.at(-1)!.id })
    const settled = ok(s, { type: 'SETTLE', turn: 1 })
    const again = dispatch(settled, { type: 'SETTLE', turn: 1 })
    expect(again.error?.code).toBe('WRONG_TURN')
    expect(again.state).toBe(settled)
    expect(settled.history).toHaveLength(1)
    expect(settled.turn).toBe(2)
  })
  it('a duplicated CHOOSE never buys twice', () => {
    const cfg = onlyCards([card('op_studio')])
    let s = rich(newGame('dup-buy', { config: cfg, professionId: 'engineer' }))
    s = dispatch(s, { type: 'DRAW_CARDS', turn: 1 }, cfg).state
    const choose = { type: 'CHOOSE', turn: 1, eventOptionId: 'ok', opportunityOptionId: 'buy' } as const
    const once = dispatch(s, choose, cfg)
    expect(once.error).toBeUndefined()
    const twice = dispatch(once.state, choose, cfg)
    expect(twice.error?.code).toBe('WRONG_PHASE')
    expect(twice.state.assets).toHaveLength(1)
    expect(twice.state.cash).toBe(once.state.cash)
    expect(once.state.cash).toBe(s.cash - 4_000_00)
  })
  it('a retried loan request (same requestId) is applied once', () => {
    const s0 = newGame('dup-loan', { professionId: 'engineer' })
    const a = { type: 'TAKE_LOAN', turn: 1, amount: s0.rules.bankLoanStep, requestId: 'r1' } as const
    const s1 = ok(s0, a)
    const r = dispatch(s1, a)
    expect(r.error?.code).toBe('DUPLICATE_REQUEST')
    expect(bankDebt(r.state)).toBe(s0.rules.bankLoanStep)
    expect(r.state.cash).toBe(s0.cash + s0.rules.bankLoanStep)
  })
  it('createGameStore ignores rejected actions and notifies on accepted ones', () => {
    const store = createGameStore('store', { professionId: 'teacher' })
    let calls = 0
    const unsub = store.subscribe(() => { calls++ })
    expect(store.dispatch({ type: 'SETTLE', turn: 1 }).error).toBeDefined()
    expect(calls).toBe(0)
    store.dispatch({ type: 'DRAW_CARDS', turn: 1 })
    expect(calls).toBe(1)
    expect(store.getState().phase).toBe('choose')
    unsub()
    store.dispatch({ type: 'TAKE_LOAN', turn: 1, amount: store.getState().rules.bankLoanStep, requestId: 'x' })
    expect(calls).toBe(1)
  })
})

describe('assets & loans', () => {
  it('buy then sell at 100% returns exactly the down payment (no money created)', () => {
    const buyer100: OpportunityCard = { id: 'op_buyer_100', kind: 'opportunity', title: 't', description: '', weight: 1, offer: { type: 'buyer', assetKind: 'real_estate', priceBps: 10000 } }
    const buyCfg = onlyCards([card('op_studio')])
    const sellCfg = onlyCards([buyer100])
    let s = rich(newGame('roundtrip', { config: buyCfg, professionId: 'engineer' }))
    const cash0 = s.cash
    const nw0 = netWorth(s)
    s = dispatch(s, { type: 'DRAW_CARDS', turn: 1 }, buyCfg).state
    s = dispatch(s, { type: 'CHOOSE', turn: 1, eventOptionId: 'ok', opportunityOptionId: 'buy' }, buyCfg).state
    expect(s.assets).toHaveLength(1)
    expect(netWorth(s)).toBe(nw0)
    const assetId = s.assets[0].id
    // Sell in the same turn is impossible (one opportunity per turn); move to next turn with no settlement drift:
    s = { ...s, phase: 'draw', hand: { event: null, opportunity: null } }
    s = dispatch(s, { type: 'DRAW_CARDS', turn: 1 }, sellCfg).state
    s = dispatch(s, { type: 'CHOOSE', turn: 1, eventOptionId: 'ok', opportunityOptionId: `sell:${assetId}` }, sellCfg).state
    expect(s.assets).toHaveLength(0)
    expect(s.loans.filter((l) => l.kind === 'mortgage')).toHaveLength(0)
    expect(s.cash).toBe(cash0)
    expect(netWorth(s)).toBe(nw0)
  })
  it('cannot buy without enough cash', () => {
    const cfg = onlyCards([card('op_duplex')])
    let s = newGame('poor', { config: cfg, professionId: 'teacher' })
    s = dispatch(s, { type: 'DRAW_CARDS', turn: 1 }, cfg).state
    const r = dispatch(s, { type: 'CHOOSE', turn: 1, eventOptionId: 'ok', opportunityOptionId: 'buy' }, cfg)
    expect(r.error?.code).toBe('CHOICE_UNAVAILABLE')
    expect(r.state).toBe(s)
  })
  it('loan limit is enforced and amounts must be step multiples', () => {
    const s0 = newGame('limit', { professionId: 'teacher' })
    const { bankLoanLimit, bankLoanStep } = s0.rules
    expect(dispatch(s0, { type: 'TAKE_LOAN', turn: 1, amount: bankLoanStep + 1, requestId: 'a' }).error?.code).toBe('INVALID_ACTION')
    expect(dispatch(s0, { type: 'TAKE_LOAN', turn: 1, amount: (Math.floor(bankLoanLimit / bankLoanStep) + 1) * bankLoanStep, requestId: 'b' }).error?.code).toBe('LOAN_LIMIT')
    const full = ok(s0, { type: 'TAKE_LOAN', turn: 1, amount: Math.floor(bankLoanLimit / bankLoanStep) * bankLoanStep, requestId: 'c' })
    expect(canBorrow(full)).toBe(false)
    expect(availableActions(full).loan.canBorrow).toBe(false)
  })
  it('borrow + immediate repay costs nothing and creates nothing; interest is charged at settlement', () => {
    const s0 = newGame('repay', { professionId: 'engineer' })
    const step1 = s0.rules.bankLoanStep
    const s1 = ok(s0, { type: 'TAKE_LOAN', turn: 1, amount: step1, requestId: 'l' })
    const s2 = ok(s1, { type: 'REPAY_LOAN', turn: 1, loanId: bankLoan(s1)!.id, amount: step1, requestId: 'p' })
    expect(s2.cash).toBe(s0.cash)
    expect(bankLoan(s2)).toBeUndefined()
    expect(totalExpenses(s1)).toBe(totalExpenses(s0) + step1 / 100) // 1%/month PLACEHOLDER
  })
  it('mortgages cannot be repaid directly', () => {
    const cfg = onlyCards([card('op_studio')])
    let s = rich(newGame('mort', { config: cfg, professionId: 'engineer' }))
    s = dispatch(s, { type: 'DRAW_CARDS', turn: 1 }, cfg).state
    s = dispatch(s, { type: 'CHOOSE', turn: 1, eventOptionId: 'ok', opportunityOptionId: 'buy' }, cfg).state
    s = dispatch(s, { type: 'SETTLE', turn: 1 }, cfg).state
    const m = s.loans.find((l) => l.kind === 'mortgage')!
    expect(dispatch(s, { type: 'REPAY_LOAN', turn: 2, loanId: m.id, amount: 1, requestId: 'm' }, cfg).error?.code).toBe('INVALID_ACTION')
  })
})

describe('settlement, win and lose', () => {
  it('settlement applies exactly one month of cashflow', () => {
    let s = newGame('cf', { config: onlyCards([card('op_nothing')]), professionId: 'nurse' })
    const before = financialStatement(s)
    const cfg = onlyCards([card('op_nothing')])
    s = dispatch(s, { type: 'DRAW_CARDS', turn: 1 }, cfg).state
    s = dispatch(s, { type: 'CHOOSE', turn: 1, eventOptionId: 'ok', opportunityOptionId: 'pass' }, cfg).state
    s = dispatch(s, { type: 'SETTLE', turn: 1 }, cfg).state
    expect(s.cash).toBe(before.cash + before.monthlyCashflow)
    expect(s.lastSettlement?.cashflow).toBe(before.monthlyCashflow)
  })

  /** State where passive income exactly equals total expenses (>= must count). */
  function exactlyCovered(): GameState {
    const s = structuredClone(newGame('cover', { professionId: 'teacher', config: onlyCards([card('op_nothing')]) }))
    s.loans = []
    s.assets = [{ id: 'A1', templateId: 't', kind: 'business', name: 'x', purchasePrice: 1, downPayment: 1, monthlyIncome: s.livingExpenses, loanId: null, acquiredTurn: 1 }]
    return s
  }
  const cfgNothing = onlyCards([card('op_nothing')])
  const turn = (s: GameState) => {
    s = dispatch(s, { type: 'DRAW_CARDS', turn: s.turn }, cfgNothing).state
    s = dispatch(s, { type: 'CHOOSE', turn: s.turn, eventOptionId: 'ok', opportunityOptionId: 'pass' }, cfgNothing).state
    return dispatch(s, { type: 'SETTLE', turn: s.turn }, cfgNothing).state
  }

  it('win needs 2 consecutive settlements with passive >= expenses (>= not >)', () => {
    let s = exactlyCovered()
    expect(isWinConditionMet(s)).toBe(true)
    s = turn(s)
    expect(s.winStreak).toBe(1)
    expect(s.status.kind).toBe('playing')
    s = turn(s)
    expect(s.status).toEqual({ kind: 'won', turn: 2, reason: 'passive_income_covers_expenses' })
    expect(s.phase).toBe('ended')
    expect(dispatch(s, { type: 'DRAW_CARDS', turn: s.turn }).error?.code).toBe('GAME_OVER')
  })
  it('a broken streak resets to 0', () => {
    let s = exactlyCovered()
    s = turn(s)
    expect(s.winStreak).toBe(1)
    s = { ...s, livingExpenses: s.livingExpenses + 1 }
    s = turn(s)
    expect(s.winStreak).toBe(0)
    expect(s.status.kind).toBe('playing')
  })
  it('loses with out_of_time after maxTurns', () => {
    let s = newGame('time', { professionId: 'engineer' })
    while (s.status.kind === 'playing') s = defaultTurn(s)
    expect(s.status).toEqual({ kind: 'lost', turn: 24, reason: 'out_of_time' })
    expect(s.history).toHaveLength(24)
  })
  it('negative cash is covered by an automatic bank loan when possible', () => {
    let s = structuredClone(newGame('neg', { professionId: 'engineer', config: cfgNothing }))
    s.cash = -50_00
    s.salary = 0
    s = turn(s)
    expect(s.status.kind).toBe('playing')
    expect(s.cash).toBeGreaterThanOrEqual(0)
    expect(s.lastSettlement!.emergencyLoan % s.rules.bankLoanStep).toBe(0)
  })
  it('loses with bankrupt when cash < 0 and the bank cannot cover it', () => {
    let s = structuredClone(newGame('bk', { professionId: 'engineer', config: cfgNothing }))
    s.loans.push({ id: 'L9', kind: 'bank', name: 'bank', principal: s.rules.bankLoanLimit, monthlyRateBps: 100, assetId: null })
    s.cash = 0
    s.salary = 0
    s = turn(s)
    expect(s.status).toEqual({ kind: 'lost', turn: 1, reason: 'bankrupt' })
    expect(s.cash).toBeLessThan(0)
  })
})

describe('policies (balance guards)', () => {
  it('end-turn-only never wins', () => {
    const r = simulate(endTurnOnlyPolicy, 300, 'guard')
    expect(r.outcomes.won).toBe(0)
  })
  it('heuristic play can win (sanity, not the balance target)', () => {
    const r = simulate(heuristicPolicy, 200, 'guard')
    expect(r.winRate).toBeGreaterThan(0.1)
    expect(r.winRate).toBeLessThan(0.95)
  })
})
