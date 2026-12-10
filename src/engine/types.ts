/**
 * Engine ↔ UI contract (引擎／前端契約) — Sprint 1.
 * Rules: docs/GAME_DESIGN.md, numbers: docs/BALANCE.md (copied into config/).
 *
 * The engine is pure TypeScript (no React / DOM / browser APIs). The UI reads
 * `GameState` + selectors and sends `GameAction`s through `dispatch()`/`step()`.
 *
 * MONEY: every `Money` value is an INTEGER number of 元 — the game's smallest
 * unit (GAME_DESIGN §0: 「全部整數元，最小單位 = 1 元」). Never fractional.
 * Rates are integer basis points (bp, 1/10000); multipliers and percentages
 * are integer permille (‰, 1/1000) or percent as named.
 *
 * TIME: one turn = one month (D-004); maxTurns = 24 (config).
 *
 * Changing this file is a contract change: notify engine + frontend owners.
 */

/** Integer 元. */
export type Money = number
/** Integer basis points (100 bp = 1 %). */
export type Bp = number
/** Integer permille (1000 = ×1.000). */
export type Permille = number

// ---------------------------------------------------------------------------
// Phase machine
// ---------------------------------------------------------------------------

/**
 * Step within the month (GAME_DESIGN §0.1). Month start is automatic (cycle
 * switch, market refresh, event draw) and lands in:
 *   'event'  — a choice event must be answered (RESOLVE_EVENT) first
 *   'action' — free actions; END_TURN settles the month
 *   'ended'  — game over; see `status` for the outcome
 * END_TURN settles, then checks bankrupt → won → timeout.
 */
export type GamePhase = 'event' | 'action' | 'ended'

export type LoseReason = 'timeout' | 'bankrupt'

/**
 * Outcome. Win (D-004, CQ-001, D-005): after settlement, BASELINE passive
 * income (computed under the 'stable' cycle) >= total expenses (incl.
 * interest) for 2 consecutive turns. Note >=, not >.
 */
export type GameStatus =
  | { kind: 'playing' }
  | { kind: 'won'; turn: number }
  | { kind: 'lost'; turn: number; reason: LoseReason }

export type Cycle = 'stable' | 'boom' | 'recession'

export type CardTag = 'property' | 'market' | 'physical' | 'digital' | 'frugal'

// ---------------------------------------------------------------------------
// Config shapes (tables from docs/BALANCE.md)
// ---------------------------------------------------------------------------

export interface ExpenseItem {
  id: string
  label: string
  amount: Money
}

export interface ProfessionDef {
  id: string
  name: string
  salary: Money
  /** Fixed monthly expense lines (rent, living, existing debt payments). */
  expenses: ExpenseItem[]
  startingCash: Money
  /** Digital-card cashflow bonus in percent (engineer 125 = +25 %, floor). 100 = none. */
  digitalCashflowPct: number
}

export interface OpportunityCardDef {
  id: string
  name: string
  tag: CardTag
  /** 1–3 = market tier; 0 = never in the market (e.g. event-granted cards). */
  tier: 0 | 1 | 2 | 3
  price: Money
  /** Down payment percent (100 = all cash). Rest becomes an asset loan. */
  downPaymentPct: number
  /** Face monthly cashflow. */
  cashflow: Money
  /** Cashflow factor in specific cycles (‰), e.g. { boom: 1500 }. */
  cycleCashflow?: Partial<Record<Cycle, Permille>>
  /** +amount per OTHER owned card with this tag (synergy). */
  synergy?: { tag: CardTag; amount: Money }
  /** Additive multiplier bonus in ‰ ("複利 +x"). */
  multAdd?: Permille
  /** Multiplicative multiplier in ‰ ("複利 ×y"). */
  multTimes?: Permille
  /** Monthly expense reduction (frugal cards). */
  expenseReduction?: Money
  /** Only one copy may be owned. */
  unique?: boolean
  /** Copies in the market deck (ASSUMPTION, not in BALANCE.md: default 2, unique cards 1). */
  copies?: number
  /** Buy/sell prices ignore the economy cycle (bonds). */
  ignoresCycle?: boolean
}

export type EventCondition =
  | { type: 'hasTag'; tag: CardTag }
  | { type: 'minCash'; amount: Money }
  /** Uses passive income of the last settlement. */
  | { type: 'minPassive'; amount: Money }

export type EventEffect =
  /** One-time cash, applied at this month's settlement. */
  | { type: 'cash'; amount: Money }
  /** One-time cash = salary × times. */
  | { type: 'cashSalaryMultiple'; times: number }
  /** Permanent salary raise: floor(salary × (100+pct)/100 / roundTo) × roundTo. */
  | { type: 'salaryRaise'; pct: number; roundTo: Money }
  /** Permanent monthly expense change. */
  | { type: 'expensePermanent'; amount: Money }
  /** One-time cash per owned card with tag. */
  | { type: 'cashPerTag'; tag: CardTag; amount: Money }
  /** Lose an owned card instead of paying cash (E06). */
  | { type: 'loseCardElseCash'; cardId: string; amount: Money }
  /** One-time cash = −floor(last settled passive × pct / 100). */
  | { type: 'passiveTax'; pct: number }
  /** Pay `cost` this month; next settlement pays a uniformly random payout. */
  | { type: 'gamble'; cost: Money; payouts: Money[] }
  /** Gain a card onto the board for free (no loan). Needs a free slot. */
  | { type: 'gainCard'; cardId: string }

export interface EventOption {
  id: string
  label: string
  effects: EventEffect[]
}

export interface EventCardDef {
  id: string
  name: string
  type: 'luck' | 'mishap' | 'choice'
  weight: number
  condition?: EventCondition
  /** Non-choice events: applied automatically at month start. */
  effects?: EventEffect[]
  /** Choice events: the player must pick one (phase 'event'). */
  options?: EventOption[]
}

export interface CycleDef {
  /** Buy price factor, percent. */
  buyPct: number
  /** Sell price factor, percent. */
  sellPct: number
}

export interface GameConfig {
  version: string
  maxTurns: number
  winStreakRequired: number
  boardSlots: number
  marketOffers: number
  rerollBaseCost: Money
  rerollStepCost: Money
  /** Credit limit = salaryMultiple × salary + passiveMultiple × last settled passive. */
  creditLimit: { salaryMultiple: number; passiveMultiple: number }
  assetLoanRateBp: Bp
  personalLoan: { step: Money; rateBp: Bp }
  emergencyLoan: { step: Money; rateBp: Bp }
  /** Sell price = floor(list price × sellBasePct% × cycle sellPct%). */
  sellBasePct: number
  /** Expenses can't drop below floor(starting expenses × pct / 100). */
  expenseFloorPct: number
  cycles: Record<Cycle, CycleDef>
  /** Transition weights (stable) and min duration / exit chance (boom/recession). */
  cycleTransition: {
    fromStable: Record<Cycle, number>
    minMonths: number
    /** Percent chance per month to return to stable once minMonths reached. */
    returnToStablePct: number
  }
  /** Tier weights by month range (inclusive). */
  tierWeights: { fromTurn: number; toTurn: number; weights: [number, number, number] }[]
  /** Fixed market for month 1. */
  firstMonthMarket: string[]
  /** Events start from this month. */
  eventsFromTurn: number
  professions: ProfessionDef[]
  cards: OpportunityCardDef[]
  events: EventCardDef[]
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

export type LoanKind = 'asset' | 'personal' | 'emergency'

export interface Loan {
  id: string
  kind: LoanKind
  principal: Money
  rateBp: Bp
  /** Asset loans: the owned asset's uid. */
  assetUid: string | null
}

export interface OwnedAsset {
  uid: string
  cardId: string
  boughtTurn: number
  /** What was actually paid in total (cycle-adjusted list price). */
  purchasePrice: Money
  loanId: string | null
}

export interface MonthEvent {
  eventId: string
  /** Chosen option id for choice events, null until resolved / for non-choice. */
  optionId: string | null
  resolved: boolean
  /** One-time cash to apply at this month's settlement. */
  cash: Money
}

export interface PendingPayout {
  dueTurn: number
  payouts: Money[]
}

export interface SettlementReport {
  turn: number
  cycle: Cycle
  salary: Money
  /** floor(base × mult / 1000), current cycle — what was paid. */
  passive: Money
  /** D-005: passive under the 'stable' cycle — what the win check uses. */
  baselinePassive: Money
  base: Money
  mult: Permille
  expenses: Money
  interest: Money
  totalExpense: Money
  eventCash: Money
  payout: Money
  cashBefore: Money
  emergencyLoan: Money
  cashAfter: Money
  winConditionMet: boolean
}

export interface GameState {
  schemaVersion: number
  configVersion: string
  seed: string
  /** Split RNG streams (uint32 mulberry32 states). */
  rng: { market: number; event: number; cycle: number }
  /** Current month, 1-based. */
  turn: number
  maxTurns: number
  phase: GamePhase
  status: GameStatus
  profession: { id: string; name: string; digitalCashflowPct: number }
  salary: Money
  /** Fixed expense lines from the profession (not repayable in Sprint 1). */
  expenseItems: ExpenseItem[]
  /** Permanent event changes to expenses (sum). */
  expenseDelta: Money
  /** floor(starting expenses × 60 %). */
  expenseFloor: Money
  cash: Money
  loans: Loan[]
  /** Ordered left → right, at most boardSlots. Order matters for multipliers. */
  board: OwnedAsset[]
  boardSlots: number
  /**
   * Card ids on offer (null = bought this month), plus per-tier draw piles
   * (index 0 = tier 1) and the discard pile (D-005). Unbought / sold cards are
   * discarded and never return in the month they were discarded.
   */
  market: {
    offers: (string | null)[]
    rerollsThisTurn: number
    piles: [string[], string[], string[]]
    discard: { cardId: string; turn: number }[]
  }
  cycle: { current: Cycle; next: Cycle; monthsInState: number }
  event: MonthEvent | null
  pendingPayouts: PendingPayout[]
  winStreak: number
  lastSettledTurn: number
  lastSettledPassive: Money
  lastSettlement: SettlementReport | null
  log: SettlementReport[]
  nextUid: number
  /** requestIds applied this turn (optional client de-dup). */
  processedRequestIds: string[]
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

interface Base {
  /** The turn the action was issued for; must equal state.turn. */
  turn: number
  /** Optional client id; a repeated id in the same turn is rejected. */
  requestId?: string
}

export type GameAction =
  | (Base & { type: 'RESOLVE_EVENT'; optionId: string })
  | (Base & { type: 'BUY_OFFER'; offerIndex: number })
  | (Base & { type: 'SELL_ASSET'; uid: string })
  | (Base & { type: 'REPLACE_ASSET'; uid: string; offerIndex: number })
  | (Base & { type: 'MOVE_ASSET'; uid: string; toIndex: number })
  | (Base & { type: 'TAKE_LOAN'; amount: Money })
  | (Base & { type: 'REPAY_LOAN'; loanId: string; amount: Money })
  | (Base & { type: 'REROLL_MARKET' })
  | (Base & { type: 'END_TURN' })

export type GameActionType = GameAction['type']

export type EngineErrorCode =
  | 'GAME_OVER'
  | 'WRONG_TURN'
  | 'WRONG_PHASE'
  | 'DUPLICATE_REQUEST'
  | 'INVALID_ACTION'
  | 'INSUFFICIENT_CASH'
  | 'CREDIT_LIMIT'
  | 'BOARD_FULL'
  | 'NOT_ALLOWED'

export interface EngineError {
  code: EngineErrorCode
  message: string
}

/** On error `state` is the exact input object (unchanged). */
export interface DispatchResult {
  state: GameState
  error?: EngineError
}

// ---------------------------------------------------------------------------
// Selector outputs
// ---------------------------------------------------------------------------

export interface PassiveBreakdown {
  /** Per board slot, left → right. */
  cards: { uid: string; cardId: string; cashflow: Money }[]
  base: Money
  mult: Permille
  passive: Money
}

export interface SettlementPreview {
  salary: Money
  passive: Money
  baselinePassive: Money
  expenses: Money
  interest: Money
  totalExpense: Money
  eventCash: Money
  /** salary + passive − totalExpense + eventCash (before emergency loans / payouts). */
  netCashflow: Money
  cashAfter: Money
  winConditionMet: boolean
}

export interface BuyPreview {
  offerIndex: number
  cardId: string
  purchasePrice: Money
  downPayment: Money
  loan: Money
  passiveBefore: Money
  passiveAfter: Money
  totalExpenseBefore: Money
  totalExpenseAfter: Money
  /** passive / totalExpense in ‰ (capped at 1000 = 100 %). */
  progressBefore: Permille
  progressAfter: Permille
  enabled: boolean
  disabledReason?: 'insufficient_cash' | 'credit_limit' | 'board_full' | 'unique_owned' | 'sold_out' | 'wrong_phase'
}

export interface ReplacePreview {
  uid: string
  offerIndex: number
  soldCardId: string
  cardId: string
  /** Sale price less the asset loan payoff. Can be negative. */
  saleProceeds: Money
  purchasePrice: Money
  downPayment: Money
  loan: Money
  cashBefore: Money
  cashAfter: Money
  passiveBefore: Money
  passiveAfter: Money
  totalExpenseBefore: Money
  totalExpenseAfter: Money
  progressBefore: Permille
  progressAfter: Permille
  enabled: boolean
  disabledReason?: 'wrong_phase' | 'not_found' | 'same_month' | 'bad_index' | 'sold_out' | 'unique_owned' | 'insufficient_cash' | 'credit_limit'
}

export interface AvailableActions {
  turn: number
  phase: GamePhase
  eventOptions: {
    id: string
    label: string
    enabled: boolean
    disabledReason?: 'wrong_phase' | 'board_full' | 'insufficient_cash'
  }[]
  offers: BuyPreview[]
  sellable: {
    uid: string
    cardId: string
    proceeds: Money
    enabled: boolean
    disabledReason?: 'wrong_phase' | 'same_month' | 'insufficient_cash'
  }[]
  canMove: boolean
  rerollCost: Money
  canReroll: boolean
  rerollDisabledReason?: 'wrong_phase' | 'insufficient_cash' | 'game_over'
  loan: { canBorrow: boolean; maxBorrow: Money; step: Money }
  repayable: { loanId: string; kind: LoanKind; maxRepay: Money }[]
  canEndTurn: boolean
}
