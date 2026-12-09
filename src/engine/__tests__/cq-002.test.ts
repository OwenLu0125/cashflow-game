import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from '../config/index.ts'
import { createGame, dispatch } from '../engine.ts'
import { availableActions, isValidRepayAmount, maxRepayAmount } from '../selectors.ts'
import type { GameAction, GameState, Loan } from '../types.ts'

const STEP = DEFAULT_CONFIG.personalLoan.step

/** Same mulberry32-as-float stream QA uses in tests/qa/qa-harness.ts. */
function makeRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rint = (rnd: () => number, n: number): number => Math.floor(rnd() * n)
const pick = <T>(rnd: () => number, xs: readonly T[]): T => xs[rint(rnd, xs.length)]

function randomNonEndAction(s: GameState, rnd: () => number): GameAction {
  const turn = rnd() < 0.03 ? s.turn + 1 : s.turn
  if (s.phase === 'event') {
    const ids = availableActions(s).eventOptions.map((o) => o.id)
    return { type: 'RESOLVE_EVENT', turn, optionId: rnd() < 0.1 ? 'NOPE' : pick(rnd, ids.length ? ids : ['A', 'B']) }
  }
  const r = rnd()
  if (r < 0.28) return { type: 'BUY_OFFER', turn, offerIndex: pick(rnd, [0, 0, 1, 1, 2, 2, 3, -1, 1.5]) }
  if (r < 0.46) return { type: 'SELL_ASSET', turn, uid: s.board.length && rnd() < 0.85 ? pick(rnd, s.board).uid : 'bogus' }
  if (r < 0.54) return { type: 'MOVE_ASSET', turn, uid: s.board.length ? pick(rnd, s.board).uid : 'bogus', toIndex: pick(rnd, [0, 1, 2, 3, 4, 5, -1]) }
  if (r < 0.66) return { type: 'TAKE_LOAN', turn, amount: pick(rnd, [1000, 1000, 2000, 3000, 500, 0, -1000, 12000, 1000.5]) }
  if (r < 0.78) {
    const loan = s.loans.length ? pick(rnd, s.loans) : undefined
    return { type: 'REPAY_LOAN', turn, loanId: loan ? loan.id : 'bogus', amount: loan ? pick(rnd, [1000, loan.principal, 500, 0, loan.principal + 1000]) : 1000 }
  }
  if (r < 0.92) return { type: 'REROLL_MARKET', turn }
  return { type: 'BUY_OFFER', turn, offerIndex: 0 }
}

/** Mirrors tests/qa/qa-harness.ts playRandomGame (seed 6004 / turn 7 repro). */
function playRandomTo(seed: number, stopAtTurn: number, maxActionsPerMonth = 5): GameState {
  const rnd = makeRng(seed * 7919 + 17)
  const profs = ['nurse', 'rider', 'engineer'] as const
  let s = createGame(seed, { professionId: profs[seed % 3] })
  for (let guard = 0; s.status.kind === 'playing' && guard < 5000; guard++) {
    if (s.turn >= stopAtTurn && s.phase === 'action') return s
    if (s.phase === 'event') {
      const ids = availableActions(s).eventOptions.filter((o) => o.enabled).map((o) => o.id)
      const r = dispatch(s, { type: 'RESOLVE_EVENT', turn: s.turn, optionId: pick(rnd, ids.length ? ids : ['A', 'B']) })
      if (r.error) throw new Error(`event: ${r.error.message}`)
      s = r.state
      continue
    }
    const k = rint(rnd, maxActionsPerMonth + 1)
    for (let i = 0; i < k && s.phase === 'action'; i++) s = dispatch(s, randomNonEndAction(s, rnd)).state
    const r = dispatch(s, { type: 'END_TURN', turn: s.turn })
    if (r.error) throw new Error(`END_TURN: ${r.error.message}`)
    s = r.state
  }
  return s
}

describe('CQ-002 maxRepay', () => {
  it('maxRepayAmount is the largest isValidRepayAmount (step multiple or full principal, ≤ cash)', () => {
    const loan = (principal: number): Loan => ({ id: 'L1', kind: 'personal', principal, rateBp: 150, assetUid: null })
    expect(maxRepayAmount(loan(4000), 3720)).toBe(3000)
    expect(isValidRepayAmount(loan(4000), 3720, 3720)).toBe(false)
    expect(isValidRepayAmount(loan(4000), 3720, 3000)).toBe(true)
    expect(maxRepayAmount(loan(4000), 4000)).toBe(4000) // full principal
    expect(maxRepayAmount(loan(4000), 5000)).toBe(4000)
    expect(maxRepayAmount(loan(2500), 2500)).toBe(2500) // odd principal, cash covers → full ok
    expect(maxRepayAmount(loan(2500), 2499)).toBe(2000)
    expect(maxRepayAmount(loan(4000), 999)).toBe(0)
  })

  it('CQ-002 repro state (originally seed 6004, turn 7): cash 3,720 + personal loan 4,000 → maxRepay 3,000', () => {
    // The seed-6004 random game no longer reaches this exact state after the Sprint 1 rebalance (D-006),
    // so the reported state (turn 7, cash 3,720, personal loan L1 = 4,000) is constructed directly.
    const s = structuredClone(createGame(6004, { professionId: 'nurse' })) as GameState
    s.cash = 3720
    s.loans = [{ id: 'L1', kind: 'personal', principal: 4000, rateBp: 150, assetUid: null }]
    const rp = availableActions(s).repayable.find((x) => x.loanId === 'L1')!
    expect(rp.maxRepay).toBe(3000)
    expect(dispatch(s, { type: 'REPAY_LOAN', turn: s.turn, loanId: 'L1', amount: 3720 }).error?.code).toBe('INVALID_ACTION')
    expect(dispatch(s, { type: 'REPAY_LOAN', turn: s.turn, loanId: 'L1', amount: 3000 }).error).toBeUndefined()
  })

  it('advertised limits match dispatch: maxRepay, maxBorrow, buy, sell, reroll', () => {
    let repayChecked = 0
    let borrowChecked = 0
    let buyChecked = 0
    let sellChecked = 0
    let rerollChecked = 0
    for (let seed = 0; seed < 200; seed++) {
      const s = playRandomTo(seed + 6000, 3 + (seed % 18), 5)
      if (s.status.kind !== 'playing' || s.phase !== 'action') continue
      const av = availableActions(s)

      for (const rp of av.repayable) {
        expect(dispatch(s, { type: 'REPAY_LOAN', turn: s.turn, loanId: rp.loanId, amount: rp.maxRepay }).error).toBeUndefined()
        expect(dispatch(s, { type: 'REPAY_LOAN', turn: s.turn, loanId: rp.loanId, amount: rp.maxRepay + 1 }).error).toBeDefined()
        repayChecked++
      }

      if (av.loan.maxBorrow > 0) {
        expect(dispatch(s, { type: 'TAKE_LOAN', turn: s.turn, amount: av.loan.maxBorrow }).error).toBeUndefined()
        expect(dispatch(s, { type: 'TAKE_LOAN', turn: s.turn, amount: av.loan.maxBorrow + 1 }).error).toBeDefined()
        expect(dispatch(s, { type: 'TAKE_LOAN', turn: s.turn, amount: av.loan.maxBorrow + av.loan.step }).error).toBeDefined()
        borrowChecked++
      } else {
        expect(dispatch(s, { type: 'TAKE_LOAN', turn: s.turn, amount: STEP }).error).toBeDefined()
      }

      for (const o of av.offers) {
        const r = dispatch(s, { type: 'BUY_OFFER', turn: s.turn, offerIndex: o.offerIndex })
        expect(!r.error, `buy ${o.cardId} enabled=${o.enabled}`).toBe(o.enabled)
        buyChecked++
      }

      for (const x of av.sellable) {
        const r = dispatch(s, { type: 'SELL_ASSET', turn: s.turn, uid: x.uid })
        expect(!r.error).toBe(x.enabled)
        sellChecked++
      }

      const reroll = dispatch(s, { type: 'REROLL_MARKET', turn: s.turn })
      expect(!reroll.error).toBe(av.canReroll)
      rerollChecked++
    }
    expect(repayChecked).toBeGreaterThan(5)
    expect(borrowChecked).toBeGreaterThan(5)
    expect(buyChecked).toBeGreaterThan(20)
    expect(sellChecked).toBeGreaterThan(5)
    expect(rerollChecked).toBeGreaterThan(20)
  })
})
