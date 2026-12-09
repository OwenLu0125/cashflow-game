import { beforeAll, describe, expect, it } from 'vitest'
import {
  baselinePassive,
  boardPassive,
  floorDiv,
  monthlyExpenses,
  settle,
  SPEC,
  sumOf,
  totalInterest,
  type CardSpec,
} from './oracle.ts'
import {
  addAsset,
  addPersonalLoan,
  cardOf,
  clone,
  craft,
  deepFreeze,
  loadEngine,
  midGameBase,
  must,
  playRandomGame,
  resolveEventAction,
  type QaEngine,
  type QaState,
} from './qa-harness.ts'

interface MultiplierStep {
  sourceUid: string
  sourceCardId: string
  reason: 'multAdd' | 'multTimes'
  value: number
  multBefore: number
  multAfter: number
}

interface SettlementSlotStep {
  slot: number
  uid: string
  cardId: string
  baseCashflow: number
  subtotal: number
  multiplierSteps: MultiplierStep[]
  multBefore: number
  multAfter: number
}

interface SettlementBreakdown {
  slots: SettlementSlotStep[]
  base: number
  mult: number
  passive: number
  baselinePassive: number
  salary: number
  expenses: number
  loanInterest: number
  totalExpense: number
  eventCash: number
  pendingPayoutOptions: number[][]
  netCashflow: number
}

let engine: QaEngine
let settlementBreakdown: (state: QaState, config?: unknown) => SettlementBreakdown

beforeAll(async () => {
  engine = await loadEngine()
  const selector = engine.mod.settlementBreakdown
  if (typeof selector !== 'function') throw new Error('Missing public settlementBreakdown selector')
  settlementBreakdown = selector as typeof settlementBreakdown
})

function oracleSlots(state: QaState, board: readonly CardSpec[]): SettlementSlotStep[] {
  let subtotal = 0
  let mult: number = SPEC.startMult
  return state.board.map(({ uid, cardId }, slot) => {
    const card = board[slot]
    let baseCashflow = card.cashflow
    const factor = card.cycleCashflow?.[state.cycle.current]
    if (factor !== undefined) baseCashflow = floorDiv(baseCashflow * factor, 1000)
    const synergy = card.synergy
    if (synergy) {
      const others = board.filter((other, index) => index !== slot && other.tag === synergy.tag).length
      baseCashflow += synergy.amount * others
    }
    if (card.tag === 'digital') {
      baseCashflow = floorDiv(baseCashflow * state.profession.digitalCashflowPct, 100)
    }
    subtotal += baseCashflow

    const multBefore = mult
    const multiplierSteps: MultiplierStep[] = []
    if (card.multAdd) {
      const multAfter = mult + card.multAdd
      multiplierSteps.push({ sourceUid: uid, sourceCardId: cardId, reason: 'multAdd', value: card.multAdd, multBefore: mult, multAfter })
      mult = multAfter
    }
    if (card.multTimes) {
      const multAfter = floorDiv(mult * card.multTimes, 1000)
      multiplierSteps.push({ sourceUid: uid, sourceCardId: cardId, reason: 'multTimes', value: card.multTimes, multBefore: mult, multAfter })
      mult = multAfter
    }
    return { slot, uid, cardId, baseCashflow, subtotal, multiplierSteps, multBefore, multAfter: mult }
  })
}

function expectBreakdown(
  pre: QaState,
  breakdown: SettlementBreakdown,
  label: string,
  payout = 0,
  board: readonly CardSpec[] = pre.board.map(({ cardId }) => cardOf(cardId)),
): void {
  expect(pre.phase, label).toBe('action')
  const cycle = pre.cycle.current
  const digitalPct = pre.profession.digitalCashflowPct
  const eventCash = pre.event?.cash ?? 0
  const expenseItemsTotal = sumOf(pre.expenseItems.map(({ amount }) => amount))
  const expenseDelta = pre.expenseDelta
  const expenseFloor = pre.expenseFloor
  const { base, mult, passive } = boardPassive(board, { cycle, digitalPct })
  const expenses = monthlyExpenses({ itemsTotal: expenseItemsTotal, delta: expenseDelta, floor: expenseFloor, board })
  const loanInterest = totalInterest(pre.loans)
  const oracle = settle({
    turn: pre.turn,
    maxTurns: pre.maxTurns,
    cash: pre.cash,
    salary: pre.salary,
    expenseItemsTotal,
    expenseDelta,
    expenseFloor,
    loans: pre.loans,
    board,
    cycle,
    digitalPct,
    lastSettledPassive: pre.lastSettledPassive,
    eventCash,
    payout,
    winStreak: pre.winStreak,
  })
  expect(breakdown, label).toStrictEqual({
    slots: oracleSlots(pre, board),
    base,
    mult,
    passive,
    baselinePassive: baselinePassive(board, { digitalPct }),
    salary: pre.salary,
    expenses,
    loanInterest,
    totalExpense: oracle.totalExpense,
    eventCash,
    pendingPayoutOptions: pre.pendingPayouts.filter(({ dueTurn }) => dueTurn === pre.turn).map(({ payouts }) => payouts),
    netCashflow: oracle.cashBeforeEmergency - pre.cash - payout,
  })
}

function expectSettlement(pre: QaState, post: QaState, label: string, breakdown = settlementBreakdown(pre)): void {
  const report = post.lastSettlement
  if (!report || report.turn !== pre.turn) throw new Error(`${label}: missing END_TURN settlement report`)
  expectBreakdown(pre, breakdown, label, report.payout)
  expect(post.cash - pre.cash - report.payout - report.emergencyLoan, label).toBe(breakdown.netCashflow)

  // Each row matches the due payout at the same position in the queue.
  // The report records their sum, so take exactly one option per row in order (zero rows sum to zero).
  const possibleTotals = breakdown.pendingPayoutOptions.reduce(
    (totals, options) => totals.flatMap((total) => options.map((option) => total + option)),
    [0],
  )
  expect(possibleTotals, `${label}, payout`).toContain(report.payout)
}

function withBoard(cards: readonly string[], professionId = 'nurse'): QaState {
  return craft(midGameBase(engine, professionId), (state) => {
    for (const cardId of cards) addAsset(state, cardId)
  })
}

const endTurn = (pre: QaState): QaState => must(engine, pre, { type: 'END_TURN', turn: pre.turn })

describe('settlementBreakdown contract', () => {
  it('matches the oracle and END_TURN at every settlement across 100 seeds per career', () => {
    let compared = 0
    const cycles = new Set<string>()
    let sawResolvedEvent = false
    let sawEventCash = false
    let sawLoan = false
    let sawPayout = false
    let sawEmergencyLoan = false
    for (const professionId of ['nurse', 'rider', 'engineer']) {
      for (let seed = 0; seed < 100; seed++) {
        const { settlements } = playRandomGame(engine, seed, { professionId, maxActionsPerMonth: 5 })
        expect(settlements.length, `${professionId}, seed ${seed}`).toBeGreaterThan(0)
        for (const { pre, post } of settlements) {
          expectSettlement(pre, post, `${professionId}, seed ${seed}, turn ${pre.turn}`)
          compared++
          cycles.add(pre.cycle.current)
          sawResolvedEvent ||= pre.event?.resolved === true
          sawEventCash ||= (pre.event?.cash ?? 0) !== 0
          sawLoan ||= pre.loans.length > 0
          sawPayout ||= (post.lastSettlement?.payout ?? 0) !== 0
          sawEmergencyLoan ||= (post.lastSettlement?.emergencyLoan ?? 0) > 0
        }
      }
    }
    expect(compared).toBeGreaterThan(300)
    expect([...cycles].sort()).toEqual(['boom', 'recession', 'stable'])
    expect({ sawResolvedEvent, sawEventCash, sawLoan, sawPayout, sawEmergencyLoan }).toEqual({
      sawResolvedEvent: true,
      sawEventCash: true,
      sawLoan: true,
      sawPayout: true,
      sawEmergencyLoan: true,
    })
  })

  it.each([
    { board: ['M1', 'M4'], after: [1100, 1320] },
    { board: ['M4', 'M1'], after: [1200, 1300] },
    // Hand calculation from 1000: +100 = 1100, +50 = 1150, ×1.2 = 1380.
    { board: ['M1', 'F3', 'M4'], after: [1100, 1150, 1380] },
    // Hand calculation from 1000: ×1.2 = 1200, +100 = 1300, +50 = 1350.
    { board: ['M4', 'M1', 'F3'], after: [1200, 1300, 1350] },
    // Hand calculation from 1000: +100 = 1100, ×1.2 = 1320, +50 = 1370.
    { board: ['M1', 'M4', 'F3'], after: [1100, 1320, 1370] },
    { board: ['M4', 'M4'], after: [1200, 1440] },
    { board: ['M4', 'B1'], after: [1200, 1200] },
    { board: ['B1', 'M4'], after: [1000, 1200] },
  ])('traces multipliers left to right on $board', ({ board, after }) => {
    const pre = withBoard(board)
    const breakdown = settlementBreakdown(pre)
    expectSettlement(pre, endTurn(pre), board.join(','), breakdown)
    expect(breakdown.slots.map(({ multAfter }) => multAfter)).toEqual(after)
    expect(breakdown.slots.flatMap(({ multiplierSteps }) => multiplierSteps.map(({ multAfter }) => multAfter)))
      .toEqual(after.filter((mult, slot) => mult !== (after[slot - 1] ?? SPEC.startMult)))
  })

  it.each([
    { name: 'an empty board', board: [], cycle: 'stable', professionId: 'nurse' },
    { name: 'H5 counting G1 and H1', board: ['G1', 'H5', 'H1'], cycle: 'stable', professionId: 'rider' },
    { name: 'B5 counting physical cards on both sides', board: ['B1', 'B5', 'B5', 'B2'], cycle: 'stable', professionId: 'rider' },
    { name: 'D1 synergy and engineer digital rounding', board: ['D1', 'D2'], cycle: 'stable', professionId: 'engineer' },
    { name: 'H3 in boom', board: ['H3', 'M4'], cycle: 'boom', professionId: 'nurse' },
    { name: 'M2 in recession', board: ['M1', 'M2'], cycle: 'recession', professionId: 'rider' },
  ] as const)('matches the oracle for $name', ({ name, board, cycle, professionId }) => {
    const pre = withBoard(board, professionId)
    pre.cycle.current = cycle
    expectSettlement(pre, endTurn(pre), name)
  })

  it('includes existing loan interest and excludes new emergency borrowing from net cashflow', () => {
    const pre = craft(midGameBase(engine, 'nurse'), (state) => {
      state.cash = 100
      state.expenseDelta = 2000
      state.lastSettledPassive = 4000
      addAsset(state, 'H3', { withLoan: true })
      addPersonalLoan(state, 1001)
    })
    const post = endTurn(pre)
    expectSettlement(pre, post, 'asset loan and personal loan before emergency borrowing')
    expect(post.lastSettlement?.emergencyLoan).toBeGreaterThan(0)
  })

  it('includes E10 event cash now and lists due payout options by queue position next turn', () => {
    const choice = craft(midGameBase(engine, 'nurse'), (state) => {
      state.phase = 'event'
      state.event = { eventId: 'E10', optionId: null, resolved: false, cash: 0 }
    })
    expect(engine.eventOptionIds(choice)[0]).toBe('A')
    const pre = must(engine, choice, resolveEventAction(choice, engine, 'first'))
    const current = settlementBreakdown(pre)
    expect(current.eventCash).toBe(-1000)
    expect(current.pendingPayoutOptions).toEqual([])
    const next = endTurn(pre)
    expectSettlement(pre, next, 'E10 cost', current)

    const due = craft(next, (state) => {
      state.pendingPayouts = [
        ...next.pendingPayouts,
        { dueTurn: state.turn + 1, payouts: [800, 900] },
        { dueTurn: state.turn, payouts: [100, 200] },
      ]
    })
    const breakdown = settlementBreakdown(due)
    expect(breakdown.pendingPayoutOptions).toEqual([[0, 500, 1500, 2300], [100, 200]])
    expectSettlement(due, endTurn(due), 'two due payouts with a future payout between them', breakdown)
  })

  it('is deterministic and leaves a deeply frozen input unchanged', () => {
    const pre = withBoard(['M1', 'D1', 'D2', 'M4'], 'engineer')
    addPersonalLoan(pre, 1000)
    pre.pendingPayouts.push({ dueTurn: pre.turn, payouts: [0, 500, 1500, 2300] })
    deepFreeze(pre)
    const before = JSON.stringify(pre)
    const first = settlementBreakdown(pre)
    const firstSnapshot = clone(first)
    const second = settlementBreakdown(pre)
    expectBreakdown(pre, firstSnapshot, 'frozen input')
    expect(first).toStrictEqual(firstSnapshot)
    expect(second).toStrictEqual(firstSnapshot)
    expect(JSON.stringify(pre)).toBe(before)
  })

  it('uses an explicit config override for card cashflow and multiplier effects', () => {
    const pre = withBoard(['M1', 'M4'])
    const config = clone(engine.mod.DEFAULT_CONFIG) as { cards: { id: string; cashflow: number; multTimes?: number }[] }
    const card = config.cards.find(({ id }) => id === 'M1')
    if (!card) throw new Error('DEFAULT_CONFIG is missing M1')
    const override = { cashflow: 271, multTimes: 1251 }
    Object.assign(card, override)
    const breakdown = settlementBreakdown(pre, config)
    const board = [{ ...cardOf('M1'), ...override }, cardOf('M4')]
    expectBreakdown(pre, breakdown, 'custom config', 0, board)
    const defaults = settlementBreakdown(pre)
    expectBreakdown(pre, defaults, 'default config')
    expect(breakdown.netCashflow).not.toBe(defaults.netCashflow)
  })
})
