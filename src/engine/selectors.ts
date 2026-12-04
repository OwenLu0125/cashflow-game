/**
 * Pure read-only selectors over GameState. The UI should use these instead of
 * re-deriving numbers. None of them need the config: rules and drawn cards are
 * snapshotted into the state.
 */
import { applyBpsFloor, loanInterest, sum } from './money.ts'
import type {
  Asset,
  AvailableActions,
  Choice,
  EventOption,
  FinancialStatement,
  GameState,
  Loan,
  Money,
} from './types.ts'

export const passiveIncome = (s: GameState): Money => sum(s.assets.map((a) => a.monthlyIncome))

export const totalIncome = (s: GameState): Money => s.salary + passiveIncome(s)

export const loanPayments = (s: GameState): Money =>
  sum(s.loans.map((l) => loanInterest(l.principal, l.monthlyRateBps)))

export const totalExpenses = (s: GameState): Money => s.livingExpenses + loanPayments(s)

/** Net cash change per turn (= per month). */
export const cashflowPerTurn = (s: GameState): Money => totalIncome(s) - totalExpenses(s)

export const assetsValue = (s: GameState): Money => sum(s.assets.map((a) => a.purchasePrice))

export const liabilities = (s: GameState): Money => sum(s.loans.map((l) => l.principal))

/** Book net worth: cash + assets at purchase price − all loan principal. */
export const netWorth = (s: GameState): Money => s.cash + assetsValue(s) - liabilities(s)

export const winStreak = (s: GameState): number => s.winStreak

/** passive >= total expenses right now (what the next settlement will test, absent changes). */
export const isWinConditionMet = (s: GameState): boolean => passiveIncome(s) >= totalExpenses(s)

export const bankLoan = (s: GameState): Loan | undefined => s.loans.find((l) => l.kind === 'bank')

export const bankDebt = (s: GameState): Money => bankLoan(s)?.principal ?? 0

/** Largest amount (multiple of the step) the bank will still lend. */
export function maxBorrow(s: GameState): Money {
  const remaining = Math.max(0, s.rules.bankLoanLimit - bankDebt(s))
  return Math.floor(remaining / s.rules.bankLoanStep) * s.rules.bankLoanStep
}

/** Can the player borrow `amount` (default: one step) right now? */
export function canBorrow(s: GameState, amount: Money = s.rules.bankLoanStep): boolean {
  return (
    s.status.kind === 'playing' &&
    amount > 0 &&
    amount % s.rules.bankLoanStep === 0 &&
    bankDebt(s) + amount <= s.rules.bankLoanLimit
  )
}

export function financialStatement(s: GameState): FinancialStatement {
  const passive = passiveIncome(s)
  const payments = loanPayments(s)
  const income = s.salary + passive
  const expenses = s.livingExpenses + payments
  return {
    salary: s.salary,
    passiveIncome: passive,
    totalIncome: income,
    livingExpenses: s.livingExpenses,
    loanPayments: payments,
    totalExpenses: expenses,
    monthlyCashflow: income - expenses,
    cash: s.cash,
    assetsValue: assetsValue(s),
    liabilities: liabilities(s),
    netWorth: netWorth(s),
  }
}

// ---------------------------------------------------------------------------
// Choices for the current hand (shared by UI and engine validation)
// ---------------------------------------------------------------------------

/** Extra monthly bank interest if `extra` is added to the bank loan. */
function bankInterestIncrease(s: GameState, extra: Money): Money {
  const before = bankDebt(s)
  return loanInterest(before + extra, s.rules.bankLoanRateBps) - loanInterest(before, s.rules.bankLoanRateBps)
}

export function eventChoice(s: GameState, option: EventOption): Choice {
  let cash = 0
  let expense = 0
  let salary = 0
  let borrow = 0
  for (const e of option.effects) {
    if (e.type === 'cash') cash += e.amount
    else if (e.type === 'expenseChange') expense += e.amount
    else if (e.type === 'salaryChange') salary += e.amount
    else borrow += e.amount
  }
  const loanOk = borrow === 0 || canBorrow(s, borrow)
  return {
    id: option.id,
    label: option.label,
    enabled: loanOk,
    ...(loanOk ? {} : { disabledReason: 'loan_limit' as const }),
    cashDelta: cash + borrow,
    passiveIncomeDelta: 0,
    salaryDelta: salary,
    expenseDelta: expense + (borrow > 0 ? bankInterestIncrease(s, borrow) : 0),
  }
}

/** Sale proceeds for an asset under a buyer offer: floor(price × bps) − mortgage. */
export function saleProceeds(s: GameState, asset: Asset, priceBps: number): Money {
  const mortgage = s.loans.find((l) => l.id === asset.loanId)?.principal ?? 0
  return applyBpsFloor(asset.purchasePrice, priceBps) - mortgage
}

const PASS: Omit<Choice, 'label'> = {
  id: 'pass', enabled: true, cashDelta: 0, passiveIncomeDelta: 0, salaryDelta: 0, expenseDelta: 0,
}

export function opportunityChoices(s: GameState): Choice[] {
  const card = s.hand.opportunity
  if (!card) return []
  const offer = card.offer
  if (offer.type === 'none') return [{ ...PASS, label: '跳過' }]
  if (offer.type === 'buyAsset') {
    const a = offer.asset
    const affordable = s.cash >= a.downPayment
    const mortgage = a.price - a.downPayment
    return [
      {
        id: 'buy',
        label: `買入 ${a.name}`,
        enabled: affordable,
        ...(affordable ? {} : { disabledReason: 'insufficient_cash' as const }),
        cashDelta: -a.downPayment,
        passiveIncomeDelta: a.monthlyIncome,
        salaryDelta: 0,
        expenseDelta: loanInterest(mortgage, a.mortgageRateBps),
      },
      { ...PASS, label: '不買' },
    ]
  }
  const sells: Choice[] = s.assets
    .filter((a) => a.kind === offer.assetKind)
    .map((a) => {
      const mortgage = s.loans.find((l) => l.id === a.loanId)
      return {
        id: `sell:${a.id}`,
        label: `賣出 ${a.name}`,
        enabled: true,
        cashDelta: saleProceeds(s, a, offer.priceBps),
        passiveIncomeDelta: -a.monthlyIncome,
        salaryDelta: 0,
        expenseDelta: mortgage ? -loanInterest(mortgage.principal, mortgage.monthlyRateBps) : 0,
      }
    })
  return [...sells, { ...PASS, label: '不賣' }]
}

export function eventChoices(s: GameState): Choice[] {
  return s.hand.event ? s.hand.event.options.map((o) => eventChoice(s, o)) : []
}

/** Everything the UI may do right now. */
export function availableActions(s: GameState): AvailableActions {
  const playing = s.status.kind === 'playing'
  const loanPhase = playing && (s.phase === 'draw' || s.phase === 'choose')
  const max = loanPhase ? maxBorrow(s) : 0
  return {
    turn: s.turn,
    phase: s.phase,
    canDraw: playing && s.phase === 'draw',
    eventOptions: playing && s.phase === 'choose' ? eventChoices(s) : [],
    opportunityOptions: playing && s.phase === 'choose' ? opportunityChoices(s) : [],
    canSettle: playing && s.phase === 'settle',
    loan: { canBorrow: max >= s.rules.bankLoanStep, maxBorrow: max, step: s.rules.bankLoanStep },
    repayableLoans: loanPhase
      ? s.loans
          .filter((l) => l.kind !== 'mortgage' && l.principal > 0)
          .map((l) => ({ loanId: l.id, name: l.name, maxRepay: Math.min(l.principal, Math.max(0, s.cash)) }))
          .filter((l) => l.maxRepay > 0)
      : [],
  }
}
