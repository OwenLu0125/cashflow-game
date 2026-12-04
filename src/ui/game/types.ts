/**
 * UI-side PROPOSAL of the engine ↔ UI contract.
 *
 * `src/engine/types.ts` is still a stub owned by 引擎 Agent. Until the real
 * engine lands, the UI codes against these shapes. They are written so that
 * they can be moved into `src/engine/types.ts` (or mapped from it) without
 * touching any component. All money is integer minor units (cents).
 */

/** Integer minor units (1 = $0.01). Never a float. */
export type Money = number

/** 'lost' = ran out of turns without escaping (D-004). Proposal: add to engine GamePhase. */
export type GamePhase = 'rat-race' | 'won' | 'bankrupt' | 'lost'

/** Sub-step inside one month. roll → choose → resolve → (endMonth) → roll … */
export type TurnStage = 'roll' | 'choose' | 'resolve'

export type AssetKind = 'realestate' | 'business' | 'stock'

export interface Asset {
  id: string
  name: string
  kind: AssetKind
  /** What the player paid in cash. */
  costBasis: Money
  /** Gross monthly income produced by this asset (counts as passive income). */
  monthlyIncome: Money
  /** Liability id financing this asset, if any. */
  liabilityId?: string
}

export interface Liability {
  id: string
  name: string
  balance: Money
  monthlyPayment: Money
  /** Bank loans can be taken / repaid freely; others are fixed. */
  kind: 'mortgage' | 'consumer' | 'bank-loan' | 'asset-debt'
}

export interface ExpenseLine {
  id: string
  label: string
  amount: Money
}

export interface Career {
  id: string
  name: string
  tagline: string
  salary: Money
  startingCash: Money
  /** Living expenses excluding liability payments. */
  expenses: ExpenseLine[]
  liabilities: Liability[]
}

export interface Player {
  careerId: string
  cash: Money
  salary: Money
  expenses: ExpenseLine[]
  assets: Asset[]
  liabilities: Liability[]
}

export type CardDeck = 'opportunity' | 'market' | 'life'

export type CardEffect =
  | {
      type: 'buy-asset'
      asset: Omit<Asset, 'id' | 'liabilityId' | 'costBasis'>
      downPayment: Money
      debt?: { balance: Money; monthlyPayment: Money }
    }
  /** Sells the player's first asset of `kind` at (costBasis + debt) × pct / 100, debt is paid off. */
  | { type: 'sell-asset'; kind: AssetKind; pricePct: number }
  | { type: 'pay'; amount: Money }
  | { type: 'finance'; name: string; balance: Money; monthlyPayment: Money }
  | { type: 'raise'; salaryDelta: Money; cost: Money }
  | { type: 'nothing' }

export interface Card {
  id: string
  deck: CardDeck
  title: string
  flavor: string
  /** Art key the UI maps to an SVG illustration. */
  art: 'house' | 'shop' | 'chart' | 'storm' | 'car' | 'gift' | 'rocket' | 'coffee' | 'tooth' | 'laptop'
  effect: CardEffect
}

/** A card currently offered to the player, with engine-computed preview. */
export interface CardOffer {
  card: Card
  available: boolean
  unavailableReason?: string
  preview: {
    cashDelta: Money
    passiveDelta: Money
    expenseDelta: Money
    /** = change in monthly cashflow */
    cashflowDelta: Money
  }
}

export interface Settlement {
  /** Month number (1-based) that was settled. */
  month: number
  salary: Money
  passiveIncome: Money
  totalExpenses: Money
  cashflow: Money
  cashBefore: Money
  cashAfter: Money
  /** Loan the bank forced to cover a negative balance, 0 if none. */
  forcedLoan: Money
  freedomStreak: number
}

export interface LogEntry {
  id: number
  month: number
  tone: 'good' | 'bad' | 'neutral'
  text: string
}

export interface GameConfig {
  careerId: string
  maxTurns?: number
}

export interface GameState {
  seed: number
  rngState: number
  /** Completed months, 0-based (matches engine stub). Current month = turn + 1. */
  turn: number
  maxTurns: number
  phase: GamePhase
  stage: TurnStage
  player: Player
  /** Last die roll (1–6) this month, null before rolling. */
  dice: number | null
  hand: CardOffer[]
  /** Consecutive settled months with passive ≥ expenses. Win at 2. */
  freedomStreak: number
  lastSettlement: Settlement | null
  log: LogEntry[]
  nextId: number
}

export type GameAction =
  | { type: 'roll' }
  | { type: 'choose'; cardId: string }
  | { type: 'pass' }
  | { type: 'endMonth' }
  | { type: 'takeLoan'; amount: Money }
  | { type: 'repayLoan'; amount: Money }
