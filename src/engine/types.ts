/**
 * Engine ↔ UI contract (引擎／前端契約).
 *
 * The engine is pure TypeScript: no React, no DOM, no browser APIs.
 * The UI reads `GameState` (plus selectors) and sends `GameAction`s through
 * `step()` / `dispatch()`. Game rules never live in UI components.
 *
 * MONEY: every `Money` value is an INTEGER number of minor currency units
 * (1 major unit = 100 minor units, i.e. "cents"). Never store fractions.
 * Display formatting is the UI's job (`formatMoney` is a debug helper).
 *
 * TIME: one turn = one month (D-004). All income / expense figures are monthly.
 *
 * Changing this file is a contract change: notify engine + frontend owners.
 */

/** Integer minor currency units (cents). */
export type Money = number
/** Basis points: 1 bps = 0.01 %. 100 bps = 1 %. Integer. */
export type Bps = number

// ---------------------------------------------------------------------------
// Phase machine & status
// ---------------------------------------------------------------------------

/**
 * Turn phase machine:
 *   draw  --DRAW_CARDS-->  choose  --CHOOSE-->  settle  --SETTLE--> (checkEnd)
 *     ^                                                                 |
 *     +--------------------- next turn (still playing) <---------------+
 *   checkEnd may instead move to `ended` (won or lost).
 */
export type GamePhase = 'draw' | 'choose' | 'settle' | 'ended'

export type LoseReason =
  /** Reached maxTurns without meeting the win condition. */
  | 'out_of_time'
  /** Cash < 0 after settlement and the bank would not lend enough to cover it. */
  | 'bankrupt'

/**
 * Win condition (D-004, CQ-001): checked after every settlement —
 * passive income >= total expenses for 2 consecutive turns
 * (`rules.winStreakRequired`, default 2). Note: >=, not >.
 */
export type WinReason = 'passive_income_covers_expenses'

export type GameStatus =
  | { kind: 'playing' }
  | { kind: 'won'; turn: number; reason: WinReason }
  | { kind: 'lost'; turn: number; reason: LoseReason }

// ---------------------------------------------------------------------------
// Professions, assets, loans
// ---------------------------------------------------------------------------

export interface StartingLoan {
  name: string
  principal: Money
  monthlyRateBps: Bps
}

export interface Profession {
  id: string
  name: string
  /** Monthly salary (active income). */
  salary: Money
  /** Monthly living expenses, excluding loan payments. */
  livingExpenses: Money
  startingCash: Money
  startingLoans: StartingLoan[]
}

export type AssetKind = 'stock' | 'real_estate' | 'business'

/** An asset offered by an opportunity card (config data). */
export interface AssetTemplate {
  id: string
  kind: AssetKind
  name: string
  /** Full purchase price (book value). */
  price: Money
  /** Cash paid now. price - downPayment is financed by a mortgage. */
  downPayment: Money
  /** Gross monthly passive income produced by the asset. */
  monthlyIncome: Money
  /** Monthly interest rate of the attached mortgage (ignored if fully paid in cash). */
  mortgageRateBps: Bps
}

/** An asset the player owns. */
export interface Asset {
  id: string
  templateId: string
  kind: AssetKind
  name: string
  purchasePrice: Money
  downPayment: Money
  monthlyIncome: Money
  /** Attached mortgage loan id, if any. */
  loanId: string | null
  acquiredTurn: number
}

export type LoanKind = 'bank' | 'mortgage' | 'starting'

/**
 * Loans are interest-only in v0: the monthly payment is the interest,
 * principal is repaid explicitly (REPAY_LOAN) or on asset sale (mortgage).
 * Payment = ceil(principal * monthlyRateBps / 10000) — see money.ts.
 */
export interface Loan {
  id: string
  kind: LoanKind
  name: string
  principal: Money
  monthlyRateBps: Bps
  /** For mortgages: the asset securing it. */
  assetId: string | null
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

export type Effect =
  /** One-time cash change (negative = cost). */
  | { type: 'cash'; amount: Money }
  /** Permanent change to monthly living expenses. */
  | { type: 'expenseChange'; amount: Money }
  /** Permanent change to monthly salary. */
  | { type: 'salaryChange'; amount: Money }
  /** Borrow from the bank now (adds to bank loan and cash). Must fit the limit. */
  | { type: 'bankLoan'; amount: Money }

export interface EventOption {
  id: string
  label: string
  effects: Effect[]
}

/** Life event. options[0] is the DEFAULT option (what a passive player gets). */
export interface EventCard {
  id: string
  kind: 'event'
  title: string
  description: string
  /** Relative draw weight (integer ≥ 1). */
  weight: number
  options: EventOption[]
}

export type Offer =
  | { type: 'buyAsset'; asset: AssetTemplate }
  /** A buyer for one asset of `assetKind`, paying purchasePrice * priceBps / 10000 (floored). */
  | { type: 'buyer'; assetKind: AssetKind; priceBps: Bps }
  /** Nothing on offer this month. */
  | { type: 'none' }

export interface OpportunityCard {
  id: string
  kind: 'opportunity'
  title: string
  description: string
  weight: number
  offer: Offer
}

export type Card = EventCard | OpportunityCard

/**
 * A selectable option shown to the player this turn.
 * Event option ids come from the card; opportunity ids are
 * `'buy'`, `'pass'` or `'sell:<assetId>'`.
 */
export interface Choice {
  id: string
  label: string
  enabled: boolean
  /** Why it is disabled (machine-readable), when enabled === false. */
  disabledReason?: 'insufficient_cash' | 'loan_limit'
  /** Immediate cash change if chosen (positive = player receives). */
  cashDelta: Money
  /** Change to monthly passive income if chosen. */
  passiveIncomeDelta: Money
  /** Change to monthly salary if chosen. */
  salaryDelta: Money
  /** Change to monthly total expenses if chosen (incl. new loan interest). */
  expenseDelta: Money
}

// ---------------------------------------------------------------------------
// Statements & history
// ---------------------------------------------------------------------------

/** Monthly financial statement (computed by `financialStatement` selector). */
export interface FinancialStatement {
  salary: Money
  passiveIncome: Money
  totalIncome: Money
  livingExpenses: Money
  loanPayments: Money
  totalExpenses: Money
  /** totalIncome - totalExpenses (per turn = per month). */
  monthlyCashflow: Money
  cash: Money
  assetsValue: Money
  liabilities: Money
  netWorth: Money
}

export interface SettlementReport {
  turn: number
  salary: Money
  passiveIncome: Money
  livingExpenses: Money
  loanPayments: Money
  cashflow: Money
  cashBefore: Money
  /** Automatic bank loan taken to cover negative cash (0 if none). */
  emergencyLoan: Money
  cashAfter: Money
  /** passiveIncome >= totalExpenses at this settlement. */
  winConditionMet: boolean
}

export interface TurnRecord {
  turn: number
  eventCardId: string
  eventOptionId: string
  opportunityCardId: string
  opportunityOptionId: string
  settlement: SettlementReport
}

/** Rules snapshotted into the state at newGame (so saves stay consistent). */
export interface GameRules {
  maxTurns: number
  winStreakRequired: number
  bankLoanStep: Money
  bankLoanRateBps: Bps
  /** Max total bank-loan principal. */
  bankLoanLimit: Money
}

// ---------------------------------------------------------------------------
// GameState
// ---------------------------------------------------------------------------

/** Fully JSON-serializable. Never mutated by the engine (new object per step). */
export interface GameState {
  schemaVersion: number
  configVersion: string
  seed: string
  /** mulberry32 internal state (uint32). */
  rngState: number
  /** Current turn (month), 1-based. */
  turn: number
  phase: GamePhase
  status: GameStatus
  profession: { id: string; name: string }
  salary: Money
  livingExpenses: Money
  cash: Money
  assets: Asset[]
  loans: Loan[]
  /** Cards drawn this turn (snapshots), null in `draw` phase. */
  hand: { event: EventCard | null; opportunity: OpportunityCard | null }
  /** Choice made this turn (set in `choose`, cleared at next turn). */
  pendingChoice: { eventOptionId: string; opportunityOptionId: string } | null
  /** Consecutive settlements with passive income >= total expenses (win at rules.winStreakRequired). */
  winStreak: number
  rules: GameRules
  /** Monotonic id counter for assets/loans. */
  nextId: number
  /** requestIds already applied this turn (idempotency for loan actions). */
  processedRequestIds: string[]
  lastSettlement: SettlementReport | null
  history: TurnRecord[]
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

/**
 * Every action carries the `turn` it was issued for. Actions for another turn,
 * in the wrong phase, after the game ended, or with an already-used
 * `requestId` are rejected without changing state.
 */
export type GameAction =
  | { type: 'DRAW_CARDS'; turn: number; requestId?: string }
  | {
      type: 'CHOOSE'
      turn: number
      eventOptionId: string
      opportunityOptionId: string
      requestId?: string
    }
  /** Allowed in draw/choose. amount must be a positive multiple of rules.bankLoanStep. */
  | { type: 'TAKE_LOAN'; turn: number; amount: Money; requestId: string }
  /** Allowed in draw/choose. Repays bank/starting loans (not mortgages). */
  | { type: 'REPAY_LOAN'; turn: number; loanId: string; amount: Money; requestId: string }
  /** Settles the month and runs checkEnd. */
  | { type: 'SETTLE'; turn: number; requestId?: string }

export type GameActionType = GameAction['type']

export type EngineErrorCode =
  | 'GAME_OVER'
  | 'WRONG_TURN'
  | 'WRONG_PHASE'
  | 'DUPLICATE_REQUEST'
  | 'INVALID_ACTION'
  | 'INVALID_CHOICE'
  | 'CHOICE_UNAVAILABLE'
  | 'LOAN_LIMIT'
  | 'INSUFFICIENT_CASH'
  | 'UNKNOWN_LOAN'

export interface EngineError {
  code: EngineErrorCode
  message: string
}

/** On error, `state` is the exact input state (same reference). */
export interface DispatchResult {
  state: GameState
  error?: EngineError
}

/** What the UI can do right now (from `availableActions` selector). */
export interface AvailableActions {
  turn: number
  phase: GamePhase
  canDraw: boolean
  eventOptions: Choice[]
  opportunityOptions: Choice[]
  canSettle: boolean
  loan: { canBorrow: boolean; maxBorrow: Money; step: Money }
  repayableLoans: { loanId: string; name: string; maxRepay: Money }[]
}

// ---------------------------------------------------------------------------
// Config (all designer-tunable numbers live in src/engine/config/)
// ---------------------------------------------------------------------------

export interface BankLoanConfig {
  step: Money
  monthlyRateBps: Bps
  /** Bank loan limit = salary * this (integer multiple). */
  maxPrincipalSalaryMultiple: number
}

export interface GameConfig {
  version: string
  maxTurns: number
  winStreakRequired: number
  bankLoan: BankLoanConfig
  professions: Profession[]
  eventCards: EventCard[]
  opportunityCards: OpportunityCard[]
}
