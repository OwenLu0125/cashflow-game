/**
 * The single adapter between React and the game engine.
 * Components never compute game math: they render `view` and call `actions`.
 */
import { useCallback, useMemo, useState } from 'react'
import * as E from './engine.ts'
import type {
  BuyPreview, CardDef, Economy, EventDef, GameAction, GamePhase, GameState, GameStatus, LogEntry, Loan, Money,
  MonthEvent, Profession, ScenarioId, SellPreview, Settlement, SettlementBreakdown,
} from './engine.ts'

export interface BoardCardView {
  id: string
  index: number
  card: CardDef
  effectiveCashflow: Money
  multBefore: number
  multAfter: number
  isNew: boolean
  sell: SellPreview
  canMoveLeft: boolean
  canMoveRight: boolean
}

export interface GameView {
  turn: number
  maxTurns: number
  status: GameStatus
  phase: GamePhase
  profession: Profession
  cash: Money
  salary: Money
  /** settlementPreview: base, mult, passive (actual), baselinePassive (D-005), expenses, interest, totalExpense, net … */
  settlement: SettlementBreakdown
  /** D-005 baseline passive / total expense, bps (10000 = 100%). */
  progressBps: number
  /** Actual − baseline passive (boom bonus > 0, recession penalty < 0). Doesn't count toward winning. */
  economyBonus: Money
  winStreak: number
  winStreakTarget: number
  economy: { current: Economy; next: Economy }
  creditLimit: Money
  debt: Money
  maxBorrow: Money
  loans: (Loan & { interest: Money })[]
  repayable: { loan: Loan; interest: Money; canRepayStep: boolean; canRepayAll: boolean; step: Money }[]
  canBorrow: boolean
  loanStep: Money
  offers: (BuyPreview | null)[]
  board: BoardCardView[]
  boardSlots: number
  rerollCost: Money
  canReroll: boolean
  event: (MonthEvent & { def: EventDef; canChoose: Record<'A' | 'B', boolean> }) | null
  canSettle: boolean
  settleBlockedReason?: string
  lastSettlement: Settlement | null
  log: LogEntry[]
}

export function deriveView(s: GameState): GameView {
  const settlement = E.settlementPreview(s)
  const t = s.turn
  const can = (a: GameAction) => E.canDispatch(s, a)
  const lineById = new Map(settlement.lines.map((l) => [l.assetId, l]))
  const repayable = E.repayableLoans(s).map((loan) => {
    const step = Math.min(E.LOAN_STEP, loan.principal)
    return {
      loan,
      interest: E.loanInterest(loan),
      step,
      canRepayStep: can({ type: 'REPAY_LOAN', turn: t, loanId: loan.id, amount: step, requestId: 'probe' }),
      canRepayAll: can({ type: 'REPAY_LOAN', turn: t, loanId: loan.id, amount: loan.principal, requestId: 'probe' }),
    }
  })
  return {
    turn: t,
    maxTurns: s.maxTurns,
    status: s.status,
    phase: s.phase,
    profession: E.profession(s),
    cash: s.cash,
    salary: s.salary,
    settlement,
    progressBps: E.escapeProgressBps(s),
    economyBonus: settlement.passive - settlement.baselinePassive,
    winStreak: s.winStreak,
    winStreakTarget: E.WIN_STREAK,
    economy: { current: s.cycle.current, next: s.cycle.next },
    creditLimit: E.creditLimit(s),
    debt: E.liabilities(s),
    maxBorrow: E.maxBorrow(s),
    loans: s.loans.map((l) => ({ ...l, interest: E.loanInterest(l) })),
    repayable,
    canBorrow: can({ type: 'TAKE_LOAN', turn: t, amount: E.LOAN_STEP, requestId: 'probe' }),
    loanStep: E.LOAN_STEP,
    offers: s.market.offers.map((_, i) => E.buyPreview(s, i)),
    board: s.assets.map((b, index) => {
      const line = lineById.get(b.id)!
      return {
        id: b.id,
        index,
        card: E.cardById(b.templateId),
        effectiveCashflow: line.cardCashflow,
        multBefore: line.multBefore,
        multAfter: line.multAfter,
        isNew: b.acquiredTurn === t,
        sell: E.sellPreview(s, b.id),
        canMoveLeft: can({ type: 'MOVE_ASSET', turn: t, assetId: b.id, toIndex: index - 1 }),
        canMoveRight: can({ type: 'MOVE_ASSET', turn: t, assetId: b.id, toIndex: index + 1 }),
      }
    }),
    boardSlots: s.boardSlots,
    rerollCost: E.rerollCost(s),
    canReroll: can({ type: 'REROLL_MARKET', turn: t }),
    event: s.event
      ? {
          ...s.event,
          def: E.eventById(s.event.eventId),
          canChoose: { A: can({ type: 'RESOLVE_EVENT', turn: t, optionId: 'A' }), B: can({ type: 'RESOLVE_EVENT', turn: t, optionId: 'B' }) },
        }
      : null,
    canSettle: can({ type: 'SETTLE', turn: t }),
    settleBlockedReason: s.status.kind !== 'playing' ? '遊戲已結束' : s.phase === 'event' ? '先處理事件' : undefined,
    lastSettlement: s.lastSettlement,
    log: s.log,
  }
}

const newSeed = () => (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0
let reqCounter = 0
const requestId = () => `ui-${Date.now().toString(36)}-${(reqCounter++).toString(36)}`

export function useGame() {
  const [state, setState] = useState<GameState | null>(null)
  /** Every action is stamped with the CURRENT state's turn inside the updater (no stale-turn races). */
  const send = useCallback((make: (s: GameState) => GameAction) => setState((s) => (s ? E.step(s, make(s)) : s)), [])

  const actions = useMemo(
    () => ({
      newGame: (professionId: string, seed: number = newSeed()) => setState(E.newGame(seed, { professionId })),
      loadScenario: (id: ScenarioId) => setState(E.loadScenario(id, newSeed())),
      quit: () => setState(null),
      buy: (index: number, replaceAssetId?: string) => send((s) => ({ type: 'BUY_OFFER', turn: s.turn, index, replaceAssetId })),
      sell: (assetId: string) => send((s) => ({ type: 'SELL_ASSET', turn: s.turn, assetId })),
      move: (assetId: string, toIndex: number) => send((s) => ({ type: 'MOVE_ASSET', turn: s.turn, assetId, toIndex })),
      borrow: () => send((s) => ({ type: 'TAKE_LOAN', turn: s.turn, amount: E.LOAN_STEP, requestId: requestId() })),
      repay: (loanId: string, amount: Money) => send((s) => ({ type: 'REPAY_LOAN', turn: s.turn, loanId, amount, requestId: requestId() })),
      reroll: () => send((s) => ({ type: 'REROLL_MARKET', turn: s.turn })),
      resolveEvent: (optionId: 'A' | 'B') => send((s) => ({ type: 'RESOLVE_EVENT', turn: s.turn, optionId })),
      settle: () => send((s) => ({ type: 'SETTLE', turn: s.turn })),
    }),
    [send],
  )

  const view = useMemo(() => (state ? deriveView(state) : null), [state])
  /** Replace-mode buy preview (board full) — engine computes, UI only asks. */
  const replacePreview = useCallback((index: number, assetId: string) => (state ? E.buyPreview(state, index, assetId) : null), [state])
  return { state, view, actions, replacePreview }
}

export type GameActions = ReturnType<typeof useGame>['actions']
