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
/** Same shape as engine v0 (engine/core-v0 408bffe). 'out_of_time' = the design docs' "timeout". */
export type WinReason = 'passive_income_covers_expenses'
export type LoseReason = 'out_of_time' | 'bankrupt'
export type GameStatus =
  | { kind: 'playing' }
  | { kind: 'won'; turn: number; reason: WinReason }
  | { kind: 'lost'; turn: number; reason: LoseReason }

/**
 * Step within the current month (NOT the outcome).
 * 'event'  = a choice event must be answered first (GAME_DESIGN §0.1 step 3)
 * 'action' = free actions: buy / sell / move / loan / reroll, then SETTLE
 * 'ended'  = status is won/lost
 * (engine v0 uses 'draw' | 'choose' | 'settle' | 'ended' for its older one-card loop.)
 */
export type GamePhase = 'event' | 'action' | 'ended'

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

/** Owned asset on the board (names follow engine v0 `Asset`: id / templateId / acquiredTurn). */
export interface Asset {
  id: string
  templateId: string
  acquiredTurn: number
}

/** engine v0 kinds: 'mortgage' (asset loan, 50 bps), 'bank' (信貸, 150 bps); + proposal 'emergency' (緊急信貸, 300 bps). */
export interface Loan {
  id: string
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
  assetId: string
  templateId: string
  cardCashflow: Money
  multBefore: number
  multAfter: number
}

export interface SettlementBreakdown {
  lines: SettlementCardLine[]
  base: Money
  /** ‰ */
  mult: number
  /** Actual passive income this month (economy-modified) — this is what hits cash. */
  passive: Money
  /** D-005: passive income under a STABLE economy. Win check + escape progress use this. */
  baselinePassive: Money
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

/** engine v0: newGame(seed, options: NewGameOptions) */
export interface NewGameOptions {
  professionId?: string
  maxTurns?: number
}

export interface GameState {
  seed: number | string
  rngState: number
  /** Current month, 1-based (1..maxTurns). */
  turn: number
  maxTurns: number
  status: GameStatus
  phase: GamePhase
  professionId: string
  salary: Money
  expenses: ExpenseLine[]
  expenseFloor: Money
  cash: Money
  loans: Loan[]
  /** The asset board, ordered left → right (settlement order), max boardSlots. */
  assets: Asset[]
  boardSlots: number
  market: { offers: (string | null)[]; rerollsThisTurn: number; /** sold / unbought card ids — not redrawn this month (PR #4) */ discard: string[] }
  cycle: { current: Economy; next: Economy; monthsInState: number }
  event: MonthEvent | null
  /** Meme-coin stake (E10) paid out at next settlement. */
  pendingStake: Money
  winStreak: number
  lastPassive: Money
  lastSettledTurn: number
  /** requestIds already applied this turn (loan idempotency, as engine v0). */
  processedRequestIds: string[]
  lastSettlement: Settlement | null
  log: LogEntry[]
  nextId: number
}

/**
 * Engine-v0 conventions: UPPER_SNAKE types, every action carries the `turn` it was issued for,
 * loan actions carry a `requestId` (idempotency). Wrong turn / phase / illegal → state unchanged.
 * TAKE_LOAN, REPAY_LOAN, SETTLE keep engine v0's exact shapes; the rest are additions the
 * Sprint 1 design (market + board) needs.
 */
export type GameAction =
  | { type: 'BUY_OFFER'; turn: number; index: number; /** board full: sell this asset first, atomically */ replaceAssetId?: string }
  | { type: 'SELL_ASSET'; turn: number; assetId: string }
  | { type: 'MOVE_ASSET'; turn: number; assetId: string; toIndex: number }
  | { type: 'TAKE_LOAN'; turn: number; amount: Money; requestId: string }
  | { type: 'REPAY_LOAN'; turn: number; loanId: string; amount: Money; requestId: string }
  | { type: 'REROLL_MARKET'; turn: number }
  | { type: 'RESOLVE_EVENT'; turn: number; optionId: 'A' | 'B' }
  | { type: 'SETTLE'; turn: number; requestId?: string }

export interface EngineError {
  code: 'GAME_OVER' | 'WRONG_TURN' | 'WRONG_PHASE' | 'DUPLICATE_REQUEST' | 'INVALID_ACTION'
  message: string
}
/** On error, `state` is the exact input state (same reference) — engine v0 `DispatchResult`. */
export interface DispatchResult {
  state: GameState
  error?: EngineError
}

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
  /** Actual (economy-modified) passive before/after. */
  passiveBefore: Money
  passiveAfter: Money
  /** D-005 baseline (stable-economy) passive before/after — drives progress. */
  baselinePassiveBefore: Money
  baselinePassiveAfter: Money
  totalExpenseBefore: Money
  totalExpenseAfter: Money
  /** baseline passive / total expense, basis points, 10000 = 100% */
  progressBefore: number
  progressAfter: number
  /** Card cashflow as it would count on the board right now (economy/synergy/perk). */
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
