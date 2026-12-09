import { describe, expect, it } from 'vitest'
import * as E from './engine.ts'
import { breakdownView, deriveView, offerView, settlementView } from './viewModel.ts'

const fresh = (): E.GameState => structuredClone(E.newGameFixture) as E.GameState
const asset = (uid: string, cardId: string) => ({ uid, cardId, boughtTurn: 0, purchasePrice: 0, loanId: null })

describe('viewModel (UI-side selectors over the real engine)', () => {
  it('maps ordered multiplier steps and both engine totals without changing slot amounts', () => {
    const s = fresh()
    const buy = E.dispatch(s, { type: 'BUY_OFFER', turn: s.turn, offerIndex: 2 })
    expect(buy.error).toBeUndefined()
    const times = E.DEFAULT_CONFIG.cards.find((c) => c.multTimes)!
    buy.state.board.push(asset('times', times.id))

    for (const board of [buy.state.board, [...buy.state.board].reverse()]) {
      const state = { ...buy.state, board }
      const engine = E.settlementBreakdown(state)
      const view = breakdownView(state)
      expect(view.lines).toEqual(engine.slots.map(({ uid, cardId, ...slot }) => ({
        ...slot, assetId: uid, templateId: cardId,
      })))
      expect(view.lines[0].multiplierSteps).toHaveLength(1)
      expect(view.lines[0].multiplierSteps[0]).toMatchObject({
        sourceUid: board[0].uid, multBefore: 1000, multAfter: engine.slots[0].multAfter,
      })
      expect(view.lines[1].multiplierSteps[0].multBefore).toBe(view.lines[0].multiplierSteps[0].multAfter)
      expect(view.lines[1].multiplierSteps[0].multAfter).toBe(engine.mult)
      expect(view.lines.at(-1)?.subtotal).toBe(engine.base)
      expect(view.passive).toBe(engine.passive)
      expect(view.passive).not.toBe(view.lines.at(-1)?.subtotal)
    }
  })

  it('keeps the engine synergy cashflows and ends on passive when the multiplier is ×1', () => {
    const s = fresh()
    s.board = [asset('a', 'B5'), asset('b', 'B1')]
    const engine = E.settlementBreakdown(s)
    const view = breakdownView(s)
    expect(view.lines.map(({ baseCashflow, subtotal }) => ({ baseCashflow, subtotal }))).toEqual(
      engine.slots.map(({ baseCashflow, subtotal }) => ({ baseCashflow, subtotal })),
    )
    expect(view.lines[0].baseCashflow).toBeGreaterThan(E.passiveIncome({ ...s, board: s.board.slice(0, 1) }))
    expect(view.lines.at(-1)?.subtotal).toBe(engine.passive)
  })

  it('offerView: cash shortfall and button label follow the engine down payment', () => {
    const s = fresh()
    const index = 2
    const { downPayment } = E.previewBuy(s, index)!
    s.cash = downPayment - 1200
    expect(offerView(s, index)).toMatchObject({
      canBuy: false, shortfall: 1200, buyLabel: '差 $1,200', unaffordable: true,
    })
    s.cash = downPayment
    expect(offerView(s, index)).toMatchObject({
      canBuy: true, shortfall: 0, buyLabel: '買入', unaffordable: false,
    })
    s.phase = 'event'
    s.cash = downPayment - 1200
    expect(offerView(s, index)).toMatchObject({
      canBuy: false, shortfall: 1200, buyLabel: '先處理本月事件', unaffordable: false,
    })
  })

  it('offerView: cost reductions and new loan interest have opposite expense deltas', () => {
    const s = fresh()
    const frugal = offerView(s, 0)!
    expect(frugal.card.expenseChange).toBe(-80)
    expect(frugal.expenseChange).toBe(-80)
    s.market.offers[0] = 'H1'
    s.cash = 100_000
    const financed = offerView(s, 0)!
    expect(financed.newInterest).toBeGreaterThan(0)
    expect(financed.expenseChange).toBe(financed.newInterest)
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
    expect(pv.buyLabel).toBe('資產板已滿')
    const rp = offerView(s, 0, 'x0')!
    expect(rp.needsReplace).toBe(false)
    expect(rp.canBuy).toBe(true)
    expect(JSON.stringify(s)).toBe(snap)
  })

  it('settlementView: net = cashAfter − cashBefore − emergency loan; lines from pre-settlement board', () => {
    const s = E.step(fresh(), { type: 'BUY_OFFER', turn: 1, offerIndex: 2 })
    const r = E.dispatch(s, { type: 'END_TURN', turn: s.turn })
    expect(r.error).toBeUndefined()
    const v = settlementView(s, r.state)!
    const rep = r.state.lastSettlement!
    expect(v.net).toBe(rep.cashAfter - rep.cashBefore - rep.emergencyLoan)
    expect(v.lines).toEqual(breakdownView(s).lines)
    expect(v.lines[0].multiplierSteps).toEqual(E.settlementBreakdown(s).slots[0].multiplierSteps)
    expect(v.passive).toBe(rep.passive)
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
