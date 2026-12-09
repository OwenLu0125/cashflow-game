/**
 * UI VIEW-MODEL types (not the engine contract).
 *
 * The engine contract lives in `src/engine/types.ts`. `src/ui/game/viewModel.ts` maps engine
 * state + engine selectors into these presentation-ready shapes, so components never read
 * raw engine state or do game math. All money is integer 元 (engine Money).
 */
import type { CardTag, Cycle, GamePhase, GameStatus, Money, MultiplierStep } from './engine.ts'

export type { CardTag, GamePhase, GameStatus, Money }
export type Economy = Cycle

export interface CardDef {
  id: string
  name: string
  tag: CardTag
  tier: number
  price: Money
  downPct: number
  cashflow: Money
  /** Card-face effect text, formatted from config fields (no numbers hardcoded in UI). */
  effectText: string
  multAdd?: number
  multMul?: number
  expenseChange?: Money
  unique?: boolean
}

export interface Loan {
  id: string
  /** UI naming: mortgage = engine 'asset', bank = engine 'personal'. */
  kind: 'mortgage' | 'bank' | 'emergency'
  name: string
  principal: Money
  monthlyRateBps: number
  assetId: string | null
}

export interface ExpenseLine {
  id: string
  label: string
  amount: Money
}

export interface Profession {
  id: string
  name: string
  salary: Money
  startingCash: Money
  expenses: ExpenseLine[]
  perk: string
  difficulty: string
}

export interface EventChoice {
  id: 'A' | 'B'
  label: string
}

export interface EventDef {
  id: string
  name: string
  kind: 'luck' | 'mishap' | 'choice'
  text: string
  choices?: EventChoice[]
}

export interface MonthEvent {
  eventId: string
  choice: 'A' | 'B' | null
  cashAtSettlement: Money
  outcome: string
}

export interface SettlementCardLine {
  slot: number
  assetId: string
  templateId: string
  baseCashflow: Money
  subtotal: Money
  multBefore: number
  multAfter: number
  multiplierSteps: MultiplierStep[]
}

export interface SettlementBreakdown {
  lines: SettlementCardLine[]
  base: Money
  mult: number
  /** Actual passive (cycle-modified) — what hits cash. */
  passive: Money
  /** D-005 baseline (stable-cycle) passive — win check + progress. */
  baselinePassive: Money
  expenses: Money
  interest: Money
  totalExpense: Money
  salary: Money
  eventCash: Money
  net: Money
}

export interface Settlement extends SettlementBreakdown {
  turn: number
  cashBefore: Money
  cashAfter: Money
  emergencyLoan: Money
  winStreak: number
}

export interface LogEntry {
  id: number
  turn: number
  tone: 'good' | 'bad' | 'neutral'
  text: string
}

export interface BuyPreview {
  index: number
  card: CardDef
  canBuy: boolean
  reason?: string
  buyLabel: string
  unaffordable: boolean
  needsReplace: boolean
  downPayment: Money
  shortfall: Money
  newLoan: Money
  newInterest: Money
  passiveBefore: Money
  passiveAfter: Money
  baselinePassiveBefore: Money
  baselinePassiveAfter: Money
  baselinePassiveChange: Money
  totalExpenseBefore: Money
  totalExpenseAfter: Money
  expenseChange: Money
  /** basis points (engine ‰ × 10), 10000 = 100% */
  progressBefore: number
  progressAfter: number
  /** Change in actual passive income if bought (engine previewBuy passiveAfter − passiveBefore). */
  effectiveCashflow: Money
}

export interface SellPreview {
  assetId: string
  canSell: boolean
  reason?: string
  price: Money
  loanPayoff: Money
  net: Money
}
