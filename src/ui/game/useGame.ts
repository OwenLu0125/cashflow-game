/**
 * The single adapter between React and the game engine.
 * Components never compute game math; they read `view` and call `actions`.
 */
import { useCallback, useMemo, useState } from 'react'
import * as E from './engine.ts'
import type { GameAction, GameState, Money, ScenarioId } from './engine.ts'

export interface GameView {
  month: number
  maxTurns: number
  cash: Money
  salary: Money
  passiveIncome: Money
  totalIncome: Money
  livingExpenses: Money
  liabilityPayments: Money
  totalExpenses: Money
  cashflow: Money
  /** 0..10000 basis points of passive / expenses. */
  freedomBp: number
  freedomStreak: number
  winStreakTarget: number
  bankLoan: Money
  loanHeadroom: Money
  netWorth: Money
  loanStep: Money
  can: {
    roll: boolean
    pass: boolean
    endMonth: boolean
    takeLoan: boolean
    repayLoan: boolean
    choose: (cardId: string) => boolean
  }
}

export function deriveView(s: GameState): GameView {
  const step = E.LOAN_STEP
  const bank = E.selectBankLoan(s)
  return {
    month: E.selectCurrentMonth(s),
    maxTurns: s.maxTurns,
    cash: s.player.cash,
    salary: s.player.salary,
    passiveIncome: E.selectPassiveIncome(s),
    totalIncome: E.selectTotalIncome(s),
    livingExpenses: E.selectLivingExpenses(s),
    liabilityPayments: E.selectLiabilityPayments(s),
    totalExpenses: E.selectTotalExpenses(s),
    cashflow: E.selectMonthlyCashflow(s),
    freedomBp: E.selectFreedomProgressBp(s),
    freedomStreak: s.freedomStreak,
    winStreakTarget: E.selectWinStreakTarget(),
    bankLoan: bank,
    loanHeadroom: E.selectLoanHeadroom(s),
    netWorth: E.selectNetWorth(s),
    loanStep: step,
    can: {
      roll: E.selectCanDispatch(s, { type: 'roll' }),
      pass: E.selectCanDispatch(s, { type: 'pass' }),
      endMonth: E.selectCanDispatch(s, { type: 'endMonth' }),
      takeLoan: E.selectCanDispatch(s, { type: 'takeLoan', amount: step }),
      repayLoan: E.selectCanDispatch(s, { type: 'repayLoan', amount: Math.min(step, bank) }),
      choose: (cardId: string) => E.selectCanDispatch(s, { type: 'choose', cardId }),
    },
  }
}

const newSeed = () => (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0

export function useGame() {
  const [state, setState] = useState<GameState | null>(null)

  const dispatch = useCallback((action: GameAction) => {
    setState((s) => (s ? E.step(s, action) : s))
  }, [])

  const actions = useMemo(
    () => ({
      newGame: (careerId: string, seed: number = newSeed()) => setState(E.createGame(seed, { careerId })),
      loadScenario: (id: ScenarioId) => setState(E.loadScenario(id, newSeed())),
      quit: () => setState(null),
      roll: () => dispatch({ type: 'roll' }),
      choose: (cardId: string) => dispatch({ type: 'choose', cardId }),
      pass: () => dispatch({ type: 'pass' }),
      endMonth: () => dispatch({ type: 'endMonth' }),
      takeLoan: () => dispatch({ type: 'takeLoan', amount: E.LOAN_STEP }),
      repayLoan: () =>
        setState((s) => (s ? E.step(s, { type: 'repayLoan', amount: Math.min(E.LOAN_STEP, E.selectBankLoan(s)) }) : s)),
    }),
    [dispatch],
  )

  const view = useMemo(() => (state ? deriveView(state) : null), [state])
  return { state, view, actions }
}

export type GameActions = ReturnType<typeof useGame>['actions']
