/**
 * Pure selectors (and the shared rule formulas the engine also uses).
 * The UI must use these for every number it shows (GAME_DESIGN §6:
 * 「預覽由引擎 selector 計算，不在 UI 算」).
 */
import { assetPurchaseChanges } from './asset-purchase.ts'
import { DEFAULT_CONFIG } from './config/index.ts'
import { ceilDiv, floorDiv, isMoney, loanInterest, sum } from './money.ts'
import type {
  AvailableActions,
  BuyPreview,
  CardTag,
  EngineErrorCode,
  EventOption,
  GameConfig,
  GameState,
  Loan,
  Money,
  OpportunityCardDef,
  OwnedAsset,
  PassiveBreakdown,
  Permille,
  ReplacePreview,
  SettlementPreview,
} from './types.ts'

export type DisabledReason =
  | NonNullable<BuyPreview['disabledReason'] | ReplacePreview['disabledReason'] | AvailableActions['rerollDisabledReason']>

/** Maps availability reasons to dispatch errors, after turn and request ID validation.
 * Ended games always dispatch GAME_OVER. Selectors without a game_over reason display wrong_phase.
 */
export const REASON_TO_ERROR_CODE: Record<DisabledReason, EngineErrorCode> = {
  wrong_phase: 'WRONG_PHASE',
  game_over: 'GAME_OVER',
  not_found: 'INVALID_ACTION',
  bad_index: 'INVALID_ACTION',
  sold_out: 'NOT_ALLOWED',
  unique_owned: 'NOT_ALLOWED',
  same_month: 'NOT_ALLOWED',
  insufficient_cash: 'INSUFFICIENT_CASH',
  credit_limit: 'CREDIT_LIMIT',
  board_full: 'BOARD_FULL',
}

export type MultiplierStepReason = 'multAdd' | 'multTimes'

export interface MultiplierStep {
  sourceUid: string
  sourceCardId: string
  reason: MultiplierStepReason
  /** Permille: +x for multAdd, ×x for multTimes. */
  value: number
  multBefore: number
  multAfter: number
}

export interface SettlementSlotStep {
  /** Zero-based board index, left to right. */
  slot: number
  uid: string
  cardId: string
  /** Cashflow added to base after the cycle factor, synergy, and digital bonus. */
  baseCashflow: number
  /** Running base after this slot. */
  subtotal: number
  /** One entry per multiplier effect, in application order. */
  multiplierSteps: MultiplierStep[]
  multBefore: number
  multAfter: number
}

export interface SettlementBreakdown {
  slots: SettlementSlotStep[]
  base: number
  mult: number
  /** floor(base × mult / 1000) in the current cycle, as paid at settlement. */
  passive: number
  /** D-005 stable-cycle passive used by the win check. */
  baselinePassive: number
  salary: number
  /** Living expenses after reductions and the expense floor. */
  expenses: number
  /** Sum of loan interest, rounded up per loan. */
  loanInterest: number
  /** Living expenses plus loan interest. */
  totalExpense: number
  /** One-off event cash already drawn this month. */
  eventCash: number
  /** Possible values for each E10 payout due this month. END_TURN draws the actual values. */
  pendingPayoutOptions: number[][]
  /** Salary + passive − totalExpense + eventCash, before random payouts and emergency loans. */
  netCashflow: number
}

export function cardDef(id: string, c: GameConfig = DEFAULT_CONFIG): OpportunityCardDef {
  const def = c.cards.find((x) => x.id === id)
  if (!def) throw new Error(`Unknown card ${id}`)
  return def
}

export const isGameOver = (s: GameState): boolean => s.status.kind !== 'playing'

export const winStreak = (s: GameState): number => s.winStreak

export function countTag(s: GameState, tag: CardTag, c: GameConfig = DEFAULT_CONFIG): number {
  return s.board.filter((a) => cardDef(a.cardId, c).tag === tag).length
}

/**
 * GAME_DESIGN §2 steps 1–3, board left → right:
 *   card_cf = floor(face × cycle‰ / 1000) + synergy; digital: floor(card_cf × pct / 100)
 *   base += card_cf; mult += multAdd; mult = floor(mult × multTimes / 1000)
 *   passive = floor(base × mult / 1000)
 */
function calculatePassive(s: GameState, c: GameConfig, slots?: SettlementSlotStep[]): PassiveBreakdown {
  let base = 0
  let mult: Permille = 1000
  const cards: PassiveBreakdown['cards'] = []
  for (const a of s.board) {
    const def = cardDef(a.cardId, c)
    const factor = def.cycleCashflow?.[s.cycle.current]
    let cf = factor === undefined ? def.cashflow : floorDiv(def.cashflow * factor, 1000)
    if (def.synergy) cf += def.synergy.amount * (countTag(s, def.synergy.tag, c) - (def.tag === def.synergy.tag ? 1 : 0))
    if (def.tag === 'digital') cf = floorDiv(cf * s.profession.digitalCashflowPct, 100)
    base += cf
    const multBefore = mult
    const multiplierSteps: MultiplierStep[] | undefined = slots ? [] : undefined
    if (def.multAdd) {
      mult += def.multAdd
      multiplierSteps?.push({ sourceUid: a.uid, sourceCardId: a.cardId, reason: 'multAdd', value: def.multAdd, multBefore, multAfter: mult })
    }
    if (def.multTimes) {
      const before = mult
      mult = floorDiv(mult * def.multTimes, 1000)
      multiplierSteps?.push({ sourceUid: a.uid, sourceCardId: a.cardId, reason: 'multTimes', value: def.multTimes, multBefore: before, multAfter: mult })
    }
    if (slots && multiplierSteps) {
      slots.push({ slot: slots.length, uid: a.uid, cardId: a.cardId, baseCashflow: cf, subtotal: base, multiplierSteps, multBefore, multAfter: mult })
    }
    cards.push({ uid: a.uid, cardId: a.cardId, cashflow: cf })
  }
  return { cards, base, mult, passive: floorDiv(base * mult, 1000) }
}

export function passiveBreakdown(s: GameState, c: GameConfig = DEFAULT_CONFIG): PassiveBreakdown {
  return calculatePassive(s, c)
}

export const passiveIncome = (s: GameState, c: GameConfig = DEFAULT_CONFIG): Money => passiveBreakdown(s, c).passive

/** D-005: passive income under the 'stable' cycle (no boom/recession modifiers). Used for the win check. */
export const baselinePassiveIncome = (s: GameState, c: GameConfig = DEFAULT_CONFIG): Money =>
  passiveBreakdown({ ...s, cycle: { ...s.cycle, current: 'stable' } }, c).passive

/** Fixed lines + permanent event changes − frugal reductions, floored at 60 % of start. */
export function expenses(s: GameState, c: GameConfig = DEFAULT_CONFIG): Money {
  const reductions = sum(s.board.map((a) => cardDef(a.cardId, c).expenseReduction ?? 0))
  const raw = sum(s.expenseItems.map((e) => e.amount)) + s.expenseDelta - reductions
  return Math.max(s.expenseFloor, raw)
}

export const interest = (s: GameState): Money => sum(s.loans.map((l) => loanInterest(l.principal, l.rateBp)))

/** 總支出 = 支出 + 利息 (used for the win check). */
export const totalExpense = (s: GameState, c: GameConfig = DEFAULT_CONFIG): Money => expenses(s, c) + interest(s)

export const totalDebt = (s: GameState): Money => sum(s.loans.map((l) => l.principal))

export function creditLimit(s: GameState, c: GameConfig = DEFAULT_CONFIG): Money {
  return c.creditLimit.salaryMultiple * s.salary + c.creditLimit.passiveMultiple * s.lastSettledPassive
}

export const availableCredit = (s: GameState, c: GameConfig = DEFAULT_CONFIG): Money =>
  Math.max(0, creditLimit(s, c) - totalDebt(s))


/** Step for a repayable (non-asset) loan. Asset loans cannot be repaid this way. */
export function repayStep(loan: Loan, c: GameConfig = DEFAULT_CONFIG): Money {
  if (loan.kind === 'personal') return c.personalLoan.step
  if (loan.kind === 'emergency') return c.emergencyLoan.step
  return 0
}

/**
 * True iff REPAY_LOAN with this amount would pass amount validation
 * (multiple of the loan step, or the full principal; at most cash).
 * Shared with dispatch so availableActions.maxRepay can never disagree (CQ-002).
 */
export function isValidRepayAmount(loan: Loan, cash: Money, amount: Money, c: GameConfig = DEFAULT_CONFIG): boolean {
  if (loan.kind === 'asset') return false
  const step = repayStep(loan, c)
  if (!isMoney(amount) || amount <= 0 || amount > loan.principal || amount > cash) return false
  return amount % step === 0 || amount === loan.principal
}

/**
 * Largest amount dispatch will accept for REPAY_LOAN on this loan:
 * full principal when cash covers it, otherwise the greatest step multiple
 * that fits in min(principal, cash). 0 if nothing can be repaid.
 */
export function maxRepayAmount(loan: Loan, cash: Money, c: GameConfig = DEFAULT_CONFIG): Money {
  const cap = Math.min(loan.principal, Math.max(0, cash))
  if (isValidRepayAmount(loan, cash, cap, c)) return cap
  const step = repayStep(loan, c)
  if (step <= 0) return 0
  const floored = Math.floor(cap / step) * step
  return isValidRepayAmount(loan, cash, floored, c) ? floored : 0
}

/** True iff TAKE_LOAN with this amount would pass amount/credit validation. */
export function isValidBorrowAmount(s: GameState, amount: Money, c: GameConfig = DEFAULT_CONFIG): boolean {
  return isMoney(amount) && amount > 0 && amount % c.personalLoan.step === 0 && amount <= availableCredit(s, c)
}

/** Largest personal loan (multiple of the step) available now. */
export function maxBorrow(s: GameState, c: GameConfig = DEFAULT_CONFIG): Money {
  const step = c.personalLoan.step
  const floored = floorDiv(availableCredit(s, c), step) * step
  return isValidBorrowAmount(s, floored, c) ? floored : 0
}

export function canBorrow(s: GameState, amount: Money = DEFAULT_CONFIG.personalLoan.step, c: GameConfig = DEFAULT_CONFIG): boolean {
  return s.phase === 'action' && s.status.kind === 'playing' && isValidBorrowAmount(s, amount, c)
}

// --- prices -----------------------------------------------------------------

export function buyPricing(s: GameState, def: OpportunityCardDef, c: GameConfig = DEFAULT_CONFIG) {
  const pct = def.ignoresCycle ? 100 : c.cycles[s.cycle.current].buyPct
  const purchasePrice = floorDiv(def.price * pct, 100) // D-005: 景氣成交價 = floor
  const downPayment = ceilDiv(def.price * pct * def.downPaymentPct, 10_000)
  return { purchasePrice, downPayment, loan: Math.max(0, purchasePrice - downPayment) }
}

/** Gross sale price: floor(list × 90 % × cycle sell %). */
export function salePrice(s: GameState, asset: OwnedAsset, c: GameConfig = DEFAULT_CONFIG): Money {
  const def = cardDef(asset.cardId, c)
  const pct = def.ignoresCycle ? 100 : c.cycles[s.cycle.current].sellPct
  return floorDiv(def.price * c.sellBasePct * pct, 10_000)
}

/** Cash received on sale after repaying the asset loan (can be negative). */
export function saleProceeds(s: GameState, asset: OwnedAsset, c: GameConfig = DEFAULT_CONFIG): Money {
  const loan = s.loans.find((l) => l.id === asset.loanId)?.principal ?? 0
  return salePrice(s, asset, c) - loan
}

/** Liquidation net worth: cash + Σ sale price (current cycle) − all debt. */
export function netWorth(s: GameState, c: GameConfig = DEFAULT_CONFIG): Money {
  return s.cash + sum(s.board.map((a) => salePrice(s, a, c))) - totalDebt(s)
}

/** Win-check progress: baseline passive / totalExpense in ‰, capped at 1000 (D-005). */
export function escapeProgress(s: GameState, c: GameConfig = DEFAULT_CONFIG): Permille {
  const total = totalExpense(s, c)
  if (total <= 0) return 1000
  return Math.min(1000, floorDiv(baselinePassiveIncome(s, c) * 1000, total))
}

/** Would the win condition hold if the month settled now? */
export const isWinConditionMet = (s: GameState, c: GameConfig = DEFAULT_CONFIG): boolean =>
  baselinePassiveIncome(s, c) >= totalExpense(s, c)

function settlementTotals(s: GameState, c: GameConfig, passive: Money) {
  const baselinePassive = baselinePassiveIncome(s, c)
  const exp = expenses(s, c)
  const int = interest(s)
  const totalExpense = exp + int
  const eventCash = s.event?.cash ?? 0
  const netCashflow = s.salary + passive - totalExpense + eventCash
  return {
    salary: s.salary, passive, baselinePassive, expenses: exp, interest: int, totalExpense, eventCash, netCashflow,
  }
}

export function previewSettlement(s: GameState, c: GameConfig = DEFAULT_CONFIG): SettlementPreview {
  const totals = settlementTotals(s, c, passiveIncome(s, c))
  return {
    ...totals,
    cashAfter: s.cash + totals.netCashflow,
    winConditionMet: totals.baselinePassive >= totals.totalExpense,
  }
}

export function settlementBreakdown(s: GameState, c: GameConfig = DEFAULT_CONFIG): SettlementBreakdown {
  const slots: SettlementSlotStep[] = []
  const { base, mult, passive } = calculatePassive(s, c, slots)
  const { interest: loanInterest, ...totals } = settlementTotals(s, c, passive)
  return {
    slots, base, mult, ...totals, loanInterest,
    pendingPayoutOptions: s.pendingPayouts.filter((p) => p.dueTurn === s.turn).map((p) => [...p.payouts]),
  }
}


export function phaseDisabledReason(s: GameState, phase: 'action' | 'event'): 'wrong_phase' | 'game_over' | undefined {
  if (isGameOver(s)) return 'game_over'
  if (s.phase !== phase) return 'wrong_phase'
  return undefined
}

/** The purchase rules in order. A replacement already has a slot from the sale. */
function purchaseDisabledReason<CapacityReason extends 'board_full' | undefined>(
  s: GameState, offerIndex: number, c: GameConfig, capacityReason: CapacityReason,
): Exclude<BuyPreview['disabledReason'], 'board_full' | 'wrong_phase'> | 'bad_index' | CapacityReason | undefined {
  if (!Number.isInteger(offerIndex) || offerIndex < 0 || offerIndex >= s.market.offers.length) return 'bad_index'
  const cardId = s.market.offers[offerIndex]
  if (cardId === null) return 'sold_out'
  const def = cardDef(cardId, c)
  const { downPayment, loan } = buyPricing(s, def, c)
  if (capacityReason) return capacityReason
  if (def.unique && s.board.some((a) => a.cardId === cardId)) return 'unique_owned'
  if (s.cash < downPayment) return 'insufficient_cash'
  if (loan > availableCredit(s, c)) return 'credit_limit'
  return undefined
}

/** Why BUY_OFFER would be rejected, assuming the action names the current turn and a fresh request ID. */
export function buyDisabledReason(s: GameState, offerIndex: number, c: GameConfig = DEFAULT_CONFIG): BuyPreview['disabledReason'] | 'bad_index' | undefined {
  if (phaseDisabledReason(s, 'action')) return 'wrong_phase'
  return purchaseDisabledReason(s, offerIndex, c, s.board.length >= s.boardSlots ? 'board_full' : undefined)
}

/** Why SELL_ASSET would be rejected, assuming the action names the current turn and a fresh request ID. */
export function sellDisabledReason(s: GameState, uid: string, c: GameConfig = DEFAULT_CONFIG): AvailableActions['sellable'][number]['disabledReason'] | 'not_found' {
  if (phaseDisabledReason(s, 'action')) return 'wrong_phase'
  const asset = s.board.find((x) => x.uid === uid)
  if (!asset) return 'not_found'
  if (asset.boughtTurn >= s.turn) return 'same_month'
  if (s.cash + saleProceeds(s, asset, c) < 0) return 'insufficient_cash'
  return undefined
}

/** Financial state after selling an asset, without touching the market or the original state. */
export function assetSaleChanges(s: GameState, asset: OwnedAsset, c: GameConfig): Pick<GameState, 'cash' | 'board' | 'loans'> {
  return {
    cash: s.cash + saleProceeds(s, asset, c),
    board: s.board.filter((a) => a.uid !== asset.uid),
    loans: asset.loanId ? s.loans.filter((l) => l.id !== asset.loanId) : s.loans,
  }
}

export function previewBuy(s: GameState, offerIndex: number, c: GameConfig = DEFAULT_CONFIG): BuyPreview | null {
  if (!Number.isInteger(offerIndex) || offerIndex < 0 || offerIndex >= s.market.offers.length) return null
  const cardId = s.market.offers[offerIndex]
  const reason = buyDisabledReason(s, offerIndex, c)
  const disabledReason = reason === 'bad_index' ? undefined : reason
  const passiveBefore = passiveIncome(s, c)
  const totalExpenseBefore = totalExpense(s, c)
  const progressBefore = escapeProgress(s, c)
  if (cardId === null) {
    return {
      offerIndex, cardId: '', purchasePrice: 0, downPayment: 0, loan: 0, passiveBefore, passiveAfter: passiveBefore,
      totalExpenseBefore, totalExpenseAfter: totalExpenseBefore, progressBefore, progressAfter: progressBefore,
      enabled: false, disabledReason,
    }
  }
  const def = cardDef(cardId, c)
  const { purchasePrice, downPayment, loan } = buyPricing(s, def, c)
  const hypo = { ...s, ...assetPurchaseChanges(s, cardId, { purchasePrice, downPayment, loan }, c.assetLoanRateBp) }
  return {
    offerIndex, cardId, purchasePrice, downPayment, loan,
    passiveBefore, passiveAfter: passiveIncome(hypo, c),
    totalExpenseBefore, totalExpenseAfter: totalExpense(hypo, c),
    progressBefore, progressAfter: escapeProgress(hypo, c),
    enabled: disabledReason === undefined,
    ...(disabledReason ? { disabledReason } : {}),
  }
}

/** Validate the sale first, then check the offer against the freed slot, cash and credit. */
export function replaceDisabledReason(s: GameState, uid: string, offerIndex: number, c: GameConfig = DEFAULT_CONFIG): ReplacePreview['disabledReason'] {
  const reason = sellDisabledReason(s, uid, c)
  if (reason) return reason
  const asset = s.board.find((a) => a.uid === uid)!
  const afterSale = { ...s, ...assetSaleChanges(s, asset, c) }
  return purchaseDisabledReason<undefined>(afterSale, offerIndex, c, undefined)
}

/** A disabled replacement leaves the after values at their current levels. */
export function previewReplace(s: GameState, uid: string, offerIndex: number, c: GameConfig = DEFAULT_CONFIG): ReplacePreview | null {
  const boardIndex = s.board.findIndex((a) => a.uid === uid)
  if (boardIndex < 0) return null
  const asset = s.board[boardIndex]
  const disabledReason = replaceDisabledReason(s, uid, offerIndex, c)
  const proceeds = saleProceeds(s, asset, c)
  const cardId = Number.isInteger(offerIndex) ? (s.market.offers[offerIndex] ?? '') : ''
  const pricing = cardId ? buyPricing(s, cardDef(cardId, c), c) : { purchasePrice: 0, downPayment: 0, loan: 0 }
  const passiveBefore = passiveIncome(s, c)
  const totalExpenseBefore = totalExpense(s, c)
  const progressBefore = escapeProgress(s, c)
  let afterReplace = s
  if (!disabledReason) {
    const afterSale = { ...s, ...assetSaleChanges(s, asset, c) }
    afterReplace = { ...afterSale, ...assetPurchaseChanges(afterSale, cardId, pricing, c.assetLoanRateBp, boardIndex) }
  }
  return {
    uid, offerIndex, soldCardId: asset.cardId, cardId, saleProceeds: proceeds, ...pricing,
    cashBefore: s.cash, cashAfter: afterReplace.cash,
    passiveBefore, passiveAfter: disabledReason ? passiveBefore : passiveIncome(afterReplace, c),
    totalExpenseBefore, totalExpenseAfter: disabledReason ? totalExpenseBefore : totalExpense(afterReplace, c),
    progressBefore, progressAfter: disabledReason ? progressBefore : escapeProgress(afterReplace, c),
    enabled: disabledReason === undefined,
    ...(disabledReason ? { disabledReason } : {}),
  }
}

export function rerollCost(s: GameState, c: GameConfig = DEFAULT_CONFIG): Money {
  return c.rerollBaseCost + c.rerollStepCost * s.market.rerollsThisTurn
}

/** Shared with dispatch: true iff the player can pay the current reroll price. */
export function canAffordReroll(s: GameState, c: GameConfig = DEFAULT_CONFIG): boolean {
  return s.cash >= rerollCost(s, c)
}

export function rerollDisabledReason(s: GameState, c: GameConfig = DEFAULT_CONFIG): AvailableActions['rerollDisabledReason'] {
  return phaseDisabledReason(s, 'action') ?? (canAffordReroll(s, c) ? undefined : 'insufficient_cash')
}

export function eventOptionDisabledReason(s: GameState, option: EventOption): AvailableActions['eventOptions'][number]['disabledReason'] {
  if (phaseDisabledReason(s, 'event')) return 'wrong_phase'
  for (const effect of option.effects) {
    if (effect.type === 'gainCard' && s.board.length >= s.boardSlots) return 'board_full'
    if (effect.type === 'gamble' && s.cash < effect.cost) return 'insufficient_cash'
  }
  return undefined
}

export function eventOptionEnabled(s: GameState, option: EventOption): boolean {
  return eventOptionDisabledReason(s, option) === undefined
}

export function availableActions(s: GameState, c: GameConfig = DEFAULT_CONFIG): AvailableActions {
  const action = phaseDisabledReason(s, 'action') === undefined
  const evDef = s.event ? c.events.find((e) => e.id === s.event!.eventId) : undefined
  const cost = rerollCost(s, c)
  const rerollReason = rerollDisabledReason(s, c)
  const max = action ? maxBorrow(s, c) : 0
  return {
    turn: s.turn,
    phase: s.phase,
    eventOptions: evDef?.options?.map((o) => {
      const disabledReason = eventOptionDisabledReason(s, o)
      return { id: o.id, label: o.label, enabled: disabledReason === undefined, ...(disabledReason ? { disabledReason } : {}) }
    }) ?? [],
    offers: s.market.offers.map((_, i) => previewBuy(s, i, c)!),
    sellable: s.board.map((a) => {
      const reason = sellDisabledReason(s, a.uid, c)
      const disabledReason = reason === 'not_found' ? undefined : reason
      const proceeds = saleProceeds(s, a, c)
      return { uid: a.uid, cardId: a.cardId, proceeds, enabled: disabledReason === undefined, ...(disabledReason ? { disabledReason } : {}) }
    }),
    canMove: action && s.board.length > 1,
    rerollCost: cost,
    canReroll: rerollReason === undefined,
    ...(rerollReason ? { rerollDisabledReason: rerollReason } : {}),
    loan: { canBorrow: max >= c.personalLoan.step, maxBorrow: max, step: c.personalLoan.step },
    repayable: action
      ? s.loans
          .filter((l) => l.kind !== 'asset')
          .map((l) => ({ loanId: l.id, kind: l.kind, maxRepay: maxRepayAmount(l, s.cash, c) }))
          .filter((l) => l.maxRepay > 0)
      : [],
    canEndTurn: action,
  }
}
