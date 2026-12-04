/**
 * UI-side PROPOSAL of the engine ↔ UI contract (Sprint 1, per docs/GAME_DESIGN.md §8 + BALANCE.md).
 *
 * `src/engine/types.ts` is owned by 引擎 Agent and still a stub. Until the real engine
 * lands, the UI codes against these shapes via `src/ui/game/engine.ts`. Anything that
 * differs from the final engine types gets mapped in that one adapter file.
 * All money is integer 元 (no decimals).
 */

/** Integer 元. Never a float. */
export type Money = number

/** Game outcome (engine decision): NOT a phase. Exact playing/won payload TBD by engine. */
export type GameStatus =
  | { kind: 'playing' }
  | { kind: 'won'; turn: number }
  | { kind: 'lost'; reason: 'timeout' | 'bankrupt' }

/** Step within the current month. 'event' = a choice event must be answered before anything else. */
export type MonthPhase = 'event' | 'action'

export type Economy = 'stable' | 'boom' | 'recession'

export type CardTag = 'property' | 'market' | 'physical' | 'digital' | 'frugal'

export interface CardDef {
  id: string
  name: string
  tag: CardTag
  tier: 1 | 2 | 3
  price: Money
  /** Down payment percent (100 = no loan). */
  downPct: number
  /** Printed monthly cashflow. */
  cashflow: Money
  /** Short effect text for the card face (≤ 2 lines). Empty when none. */
  effectText: string
  /** Multiplier add, in ‰ (100 = +0.1). */
  multAdd?: number
  /** Multiplier factor, in ‰ (1200 = ×1.2). */
  multMul?: number
  /** Monthly expense reduction (frugal cards). */
  expenseCut?: Money
  /** Only one copy may be owned. */
  unique?: boolean
  /** Buy/sell prices ignore the economy (bonds). */
  ignoresEconomy?: boolean
  /** Cashflow modifier by economy, in % (150 = ×1.5). */
  economyCashflowPct?: Partial<Record<Economy, number>>
  /** + amount per OTHER owned card with this tag. */
  synergy?: { tag: CardTag; amount: Money }
}

export interface OwnedAsset {
  uid: string
  cardId: string
  boughtTurn: number
}

export interface Loan {
  id: string
  kind: 'asset' | 'personal' | 'emergency'
  principal: Money
  /** Monthly rate in basis points. */
  rateBp: number
  assetUid?: string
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
  /** Engineer: digital cards cashflow × pct / 100. */
  digitalBonusPct?: number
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
  /** For choice events: null until answered. */
  choice: 'A' | 'B' | null
  /** One-time cash applied at this month's settlement (GAME_DESIGN §2 step 6). */
  cashAtSettlement: Money
  /** Human-readable outcome once known. */
  outcome: string
}

/** Per-card step of the settlement, left → right, for the settlement animation. */
export interface SettlementCardLine {
  uid: string
  cardId: string
  cardCashflow: Money
  multBefore: number
  multAfter: number
}

export interface SettlementBreakdown {
  lines: SettlementCardLine[]
  base: Money
  /** ‰ */
  mult: number
  passive: Money
  expenses: Money
  interest: Money
  totalExpense: Money
  salary: Money
  eventCash: Money
  /** salary + passive − totalExpense + eventCash */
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

export interface GameConfig {
  professionId: string
  maxTurns?: number
}

export interface GameState {
  seed: number
  rng: number
  /** Current month, 1-based (1..maxTurns). */
  turn: number
  maxTurns: number
  status: GameStatus
  phase: MonthPhase
  professionId: string
  salary: Money
  expenses: ExpenseLine[]
  expenseFloor: Money
  cash: Money
  loans: Loan[]
  /** Ordered left → right, max boardSlots. */
  board: OwnedAsset[]
  boardSlots: number
  market: { offers: (string | null)[]; rerollsThisTurn: number }
  cycle: { current: Economy; next: Economy; monthsInState: number }
  event: MonthEvent | null
  /** Meme-coin stake (E10) paid out at next settlement. */
  pendingStake: Money
  winStreak: number
  lastPassive: Money
  lastSettledTurn: number
  lastSettlement: Settlement | null
  log: LogEntry[]
  nextId: number
}

export type GameAction =
  | { type: 'buyOffer'; index: number; /** board full: sell this asset first, atomically */ replaceUid?: string }
  | { type: 'sellAsset'; uid: string }
  | { type: 'moveAsset'; uid: string; toIndex: number }
  | { type: 'takeLoan'; amount: Money }
  | { type: 'repayLoan'; loanId: string; amount: Money }
  | { type: 'rerollMarket' }
  | { type: 'resolveEvent'; choice: 'A' | 'B' }
  | { type: 'endTurn' }

/** Engine-computed preview for buying market offer `index`. */
export interface BuyPreview {
  index: number
  card: CardDef
  canBuy: boolean
  reason?: string
  needsReplace: boolean
  downPayment: Money
  newLoan: Money
  newInterest: Money
  passiveBefore: Money
  passiveAfter: Money
  totalExpenseBefore: Money
  totalExpenseAfter: Money
  /** basis points, 10000 = 100% */
  progressBefore: number
  progressAfter: number
  /** Card cashflow as it would count on the board right now (economy/synergy/perk). */
  effectiveCashflow: Money
}

export interface SellPreview {
  uid: string
  canSell: boolean
  reason?: string
  price: Money
  loanPayoff: Money
  net: Money
}
