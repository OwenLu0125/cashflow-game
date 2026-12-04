import { describe, expect, it } from 'vitest'
import * as E from './engine.ts'
import { boardLines, deriveView, offerView, settlementView } from './viewModel.ts'

const fresh = (): E.GameState => structuredClone(E.newGameFixture) as E.GameState
const asset = (uid: string, cardId: string) => ({ uid, cardId, boughtTurn: 0, purchasePrice: 0, loanId: null })

describe('viewModel (UI-side selectors over the real engine)', () => {
  it('boardLines: per-card mult steps chain to the engine final mult, left to right', () => {
    const s = fresh()
    const add = E.DEFAULT_CONFIG.cards.find((c) => c.multAdd && !c.expenseReduction)!
    const times = E.DEFAULT_CONFIG.cards.find((c) => c.multTimes)!
    s.board = [asset('a', add.id), asset('b', times.id)]
    const lines = boardLines(s)
    expect(lines.map((l) => l.assetId)).toEqual(['a', 'b'])
    expect(lines[0].multBefore).toBe(1000)
    expect(lines[0].multAfter).toBe(1000 + add.multAdd!)
    expect(lines[1].multBefore).toBe(lines[0].multAfter)
    expect(lines[1].multAfter).toBe(E.passiveBreakdown(s).mult)
    // order matters: × first then + gives a different chain, still matching the engine
    s.board = [asset('b', times.id), asset('a', add.id)]
    expect(boardLines(s).at(-1)!.multAfter).toBe(E.passiveBreakdown(s).mult)
  })

  it('offerView: board full asks for replace; replace preview is a pure dry-run', () => {
    const s = fresh()
    s.phase = 'action'
    s.cash = 1_000_000
    const filler = E.DEFAULT_CONFIG.cards.filter((c) => !c.unique)[0]
    s.board = Array.from({ length: E.DEFAULT_CONFIG.boardSlots }, (_, i) => asset(`x${i}`, filler.id))
    const snap = JSON.stringify(s)
    const pv = offerView(s, 0)!
    expect(pv.needsReplace).toBe(true)
    expect(pv.canBuy).toBe(false)
    const rp = offerView(s, 0, 'x0')!
    expect(rp.needsReplace).toBe(false)
    expect(rp.canBuy).toBe(true)
    expect(JSON.stringify(s)).toBe(snap)
  })

  it('settlementView: net = cashAfter − cashBefore − emergency loan; lines from pre-settlement board', () => {
    let s = fresh()
    if (s.phase === 'event') {
      const r = E.dispatch(s, { type: 'RESOLVE_EVENT', turn: s.turn, optionId: 'A' })
      if (!r.error) s = r.state
    }
    const r = E.dispatch(s, { type: 'END_TURN', turn: s.turn })
    expect(r.error).toBeUndefined()
    const v = settlementView(s, r.state)!
    const rep = r.state.lastSettlement!
    expect(v.net).toBe(rep.cashAfter - rep.cashBefore - rep.emergencyLoan)
    expect(v.lines).toEqual(boardLines(s))
  })

  it('deriveView: progress bar tracks the engine baseline escapeProgress (‰ → bps)', () => {
    const s = structuredClone(E.oneTurnBeforeWinFixture) as E.GameState
    const v = deriveView(s, null, [])
    expect(v.progressBps).toBe(E.escapeProgress(s) * 10)
    expect(v.status).toEqual(s.status)
  })
})

describe('repay validity comes from the engine', () => {
  it('step and full repay flags match an engine dry-run', () => {
    const s = structuredClone(E.midGameFixture) as E.GameState
    const v = deriveView(s, null, [])
    for (const r of v.repayable) {
      const ok = (amount: number) => !E.dispatch(s, { type: 'REPAY_LOAN', turn: s.turn, loanId: r.loan.id, amount }).error
      expect(r.canRepayStep).toBe(ok(r.step))
      expect(r.canRepayAll).toBe(ok(r.loan.principal))
    }
  })
})
