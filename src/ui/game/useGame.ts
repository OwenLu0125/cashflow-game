/**
 * The single adapter between React and the game engine.
 * Components never compute game math: they render `view` and call `actions`.
 */
import { useCallback, useMemo, useState } from 'react'
import * as E from './engine.ts'
import type {
  BuyPreview, CardDef, Economy, EventDef, GameAction, GameState, GameStatus, LogEntry, Loan, Money,
  MonthEvent, Profession, ScenarioId, SellPreview, Settlement, SettlementBreakdown,
} from './engine.ts'

export interface BoardCardView {
  uid: string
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
  phase: GameState['phase']
  profession: Profession
  cash: Money
  salary: Money
  settlement: SettlementBreakdown
  /** basis points, 10000 = 100% */
  progressBp: number
  winStreak: number
  winStreakTarget: number
  economy: { current: Economy; next: Economy }
  creditLimit: Money
  debt: Money
  creditHeadroom: Money
  loans: Loan[]
  repayable: { loan: Loan; interest: Money; canRepayStep: boolean; canRepayAll: boolean; step: Money }[]
  canBorrow: boolean
  loanStep: Money
  offers: (BuyPreview | null)[]
  board: BoardCardView[]
  boardSlots: number
  rerollCost: Money
  canReroll: boolean
  event: (MonthEvent & { def: EventDef; canChoose: Record<'A' | 'B', boolean> }) | null
  canEndTurn: boolean
  endTurnReason?: string
  lastSettlement: Settlement | null
  log: LogEntry[]
}

export function deriveView(s: GameState): GameView {
  const settlement = E.selectSettlementPreview(s)
  const can = (a: GameAction) => E.selectCanDispatch(s, a)
  const lineByUid = new Map(settlement.lines.map((l) => [l.uid, l]))
  const repayable = E.selectRepayableLoans(s).map((loan) => {
    const step = Math.min(E.LOAN_STEP, loan.principal)
    return {
      loan,
      interest: Math.ceil((loan.principal * loan.rateBp) / 10000),
      step,
      canRepayStep: can({ type: 'repayLoan', loanId: loan.id, amount: step }),
      canRepayAll: can({ type: 'repayLoan', loanId: loan.id, amount: loan.principal }),
    }
  })
  return {
    turn: s.turn,
    maxTurns: s.maxTurns,
    status: s.status,
    phase: s.phase,
    profession: E.selectProfession(s),
    cash: s.cash,
    salary: s.salary,
    settlement,
    progressBp: E.selectEscapeProgressBp(s),
    winStreak: s.winStreak,
    winStreakTarget: E.WIN_STREAK,
    economy: { current: s.cycle.current, next: s.cycle.next },
    creditLimit: E.selectCreditLimit(s),
    debt: E.selectDebt(s),
    creditHeadroom: E.selectCreditHeadroom(s),
    loans: s.loans,
    repayable,
    canBorrow: can({ type: 'takeLoan', amount: E.LOAN_STEP }),
    loanStep: E.LOAN_STEP,
    offers: s.market.offers.map((_, i) => E.selectBuyPreview(s, i)),
    board: s.board.map((b, index) => {
      const line = lineByUid.get(b.uid)!
      return {
        uid: b.uid,
        index,
        card: E.cardById(b.cardId),
        effectiveCashflow: line.cardCashflow,
        multBefore: line.multBefore,
        multAfter: line.multAfter,
        isNew: b.boughtTurn === s.turn,
        sell: E.selectSellPreview(s, b.uid),
        canMoveLeft: can({ type: 'moveAsset', uid: b.uid, toIndex: index - 1 }),
        canMoveRight: can({ type: 'moveAsset', uid: b.uid, toIndex: index + 1 }),
      }
    }),
    boardSlots: s.boardSlots,
    rerollCost: E.selectRerollCost(s),
    canReroll: can({ type: 'rerollMarket' }),
    event: s.event
      ? {
          ...s.event,
          def: E.eventById(s.event.eventId),
          canChoose: { A: can({ type: 'resolveEvent', choice: 'A' }), B: can({ type: 'resolveEvent', choice: 'B' }) },
        }
      : null,
    canEndTurn: can({ type: 'endTurn' }),
    endTurnReason: s.status.kind !== 'playing' ? '遊戲已結束' : s.phase === 'event' ? '先處理事件' : undefined,
    lastSettlement: s.lastSettlement,
    log: s.log,
  }
}

/** Replace-mode buy preview (board full): engine computes it, UI only asks. */
export function previewReplace(s: GameState, index: number, replaceUid: string): BuyPreview | null {
  return E.selectBuyPreview(s, index, replaceUid)
}

const newSeed = () => (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0

export function useGame() {
  const [state, setState] = useState<GameState | null>(null)
  const dispatch = useCallback((action: GameAction) => setState((s) => (s ? E.step(s, action) : s)), [])

  const actions = useMemo(
    () => ({
      newGame: (professionId: string, seed: number = newSeed()) => setState(E.createGame(seed, { professionId })),
      loadScenario: (id: ScenarioId) => setState(E.loadScenario(id, newSeed())),
      quit: () => setState(null),
      buy: (index: number, replaceUid?: string) => dispatch({ type: 'buyOffer', index, replaceUid }),
      sell: (uid: string) => dispatch({ type: 'sellAsset', uid }),
      move: (uid: string, toIndex: number) => dispatch({ type: 'moveAsset', uid, toIndex }),
      borrow: () => dispatch({ type: 'takeLoan', amount: E.LOAN_STEP }),
      repay: (loanId: string, amount: Money) => dispatch({ type: 'repayLoan', loanId, amount }),
      reroll: () => dispatch({ type: 'rerollMarket' }),
      resolveEvent: (choice: 'A' | 'B') => dispatch({ type: 'resolveEvent', choice }),
      endTurn: () => dispatch({ type: 'endTurn' }),
    }),
    [dispatch],
  )

  const view = useMemo(() => (state ? deriveView(state) : null), [state])
  const replacePreview = useCallback((index: number, uid: string) => (state ? previewReplace(state, index, uid) : null), [state])
  return { state, view, actions, replacePreview }
}

export type GameActions = ReturnType<typeof useGame>['actions']
