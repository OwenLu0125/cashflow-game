/**
 * Pure selectors (and the shared rule formulas the engine also uses).
 * The UI must use these for every number it shows (GAME_DESIGN §6:
 * 「預覽由引擎 selector 計算，不在 UI 算」).
 */
import { DEFAULT_CONFIG } from './config/index.ts'
import { ceilDiv, floorDiv, isMoney, loanInterest, sum } from './money.ts'
import type {
  AvailableActions,
  BuyPreview,
  CardTag,
  EventOption,
  GameConfig,
  GameState,
  Loan,
  Money,
  OpportunityCardDef,
  OwnedAsset,
  PassiveBreakdown,
  Permille,
  SettlementPreview,
} from './types.ts'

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
export function passiveBreakdown(s: GameState, c: GameConfig = DEFAULT_CONFIG): PassiveBreakdown {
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
    if (def.multAdd) mult += def.multAdd
    if (def.multTimes) mult = floorDiv(mult * def.multTimes, 1000)
    cards.push({ uid: a.uid, cardId: a.cardId, cashflow: cf })
  }
  return { cards, base, mult, passive: floorDiv(base * mult, 1000) }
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

export function previewSettlement(s: GameState, c: GameConfig = DEFAULT_CONFIG): SettlementPreview {
  const passive = passiveIncome(s, c)
  const baselinePassive = baselinePassiveIncome(s, c)
  const exp = expenses(s, c)
  const int = interest(s)
  const eventCash = s.event?.cash ?? 0
  const net = s.salary + passive - exp - int + eventCash
  return {
    salary: s.salary, passive, baselinePassive, expenses: exp, interest: int, totalExpense: exp + int,
    eventCash, netCashflow: net, cashAfter: s.cash + net, winConditionMet: baselinePassive >= exp + int,
  }
}


/** Why BUY_OFFER would be rejected, or undefined if it would succeed (ignoring phase). Shared with dispatch. */
export function buyDisabledReason(s: GameState, offerIndex: number, c: GameConfig = DEFAULT_CONFIG): BuyPreview['disabledReason'] | 'bad_index' | undefined {
  if (!Number.isInteger(offerIndex) || offerIndex < 0 || offerIndex >= s.market.offers.length) return 'bad_index'
  const cardId = s.market.offers[offerIndex]
  if (cardId === null) return 'sold_out'
  const def = cardDef(cardId, c)
  const { downPayment, loan } = buyPricing(s, def, c)
  if (s.board.length >= s.boardSlots) return 'board_full'
  if (def.unique && s.board.some((a) => a.cardId === cardId)) return 'unique_owned'
  if (s.cash < downPayment) return 'insufficient_cash'
  if (loan > availableCredit(s, c)) return 'credit_limit'
  return undefined
}

/** Why SELL_ASSET would be rejected, or undefined if it would succeed (ignoring unknown uid / phase). */
export function sellDisabledReason(s: GameState, uid: string, c: GameConfig = DEFAULT_CONFIG): 'not_found' | 'same_month' | 'insufficient_cash' | undefined {
  const asset = s.board.find((x) => x.uid === uid)
  if (!asset) return 'not_found'
  if (asset.boughtTurn >= s.turn) return 'same_month'
  if (s.cash + saleProceeds(s, asset, c) < 0) return 'insufficient_cash'
  return undefined
}

export function previewBuy(s: GameState, offerIndex: number, c: GameConfig = DEFAULT_CONFIG): BuyPreview | null {
  if (offerIndex < 0 || offerIndex >= s.market.offers.length) return null
  const cardId = s.market.offers[offerIndex]
  const passiveBefore = passiveIncome(s, c)
  const totalExpenseBefore = totalExpense(s, c)
  const progressBefore = escapeProgress(s, c)
  if (cardId === null) {
    return {
      offerIndex, cardId: '', purchasePrice: 0, downPayment: 0, loan: 0, passiveBefore, passiveAfter: passiveBefore,
      totalExpenseBefore, totalExpenseAfter: totalExpenseBefore, progressBefore, progressAfter: progressBefore,
      enabled: false, disabledReason: 'sold_out',
    }
  }
  const def = cardDef(cardId, c)
  const { purchasePrice, downPayment, loan } = buyPricing(s, def, c)
  const hypo: GameState = {
    ...s,
    board: [...s.board, { uid: '__preview', cardId, boughtTurn: s.turn, purchasePrice, loanId: loan > 0 ? '__previewLoan' : null }],
    loans: loan > 0 ? [...s.loans, { id: '__previewLoan', kind: 'asset', principal: loan, rateBp: c.assetLoanRateBp, assetUid: '__preview' }] : s.loans,
  }
  const reason = buyDisabledReason(s, offerIndex, c)
  const disabledReason: BuyPreview['disabledReason'] = reason === 'bad_index' ? 'sold_out' : reason
  return {
    offerIndex, cardId, purchasePrice, downPayment, loan,
    passiveBefore, passiveAfter: passiveIncome(hypo, c),
    totalExpenseBefore, totalExpenseAfter: totalExpense(hypo, c),
    progressBefore, progressAfter: escapeProgress(hypo, c),
    enabled: s.phase === 'action' && disabledReason === undefined,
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

export function eventOptionEnabled(s: GameState, o: EventOption): boolean {
  return o.effects.every((fx) => {
    if (fx.type === 'gainCard') return s.board.length < s.boardSlots
    if (fx.type === 'gamble') return s.cash >= fx.cost
    return true
  })
}

export function availableActions(s: GameState, c: GameConfig = DEFAULT_CONFIG): AvailableActions {
  const action = s.phase === 'action' && s.status.kind === 'playing'
  const evDef = s.event ? c.events.find((e) => e.id === s.event!.eventId) : undefined
  const cost = rerollCost(s, c)
  const max = action ? maxBorrow(s, c) : 0
  return {
    turn: s.turn,
    phase: s.phase,
    eventOptions:
      s.phase === 'event' && evDef?.options
        ? evDef.options.map((o) => ({ id: o.id, label: o.label, enabled: eventOptionEnabled(s, o) }))
        : [],
    offers: action ? s.market.offers.map((_, i) => previewBuy(s, i, c)!) : [],
    sellable: action
      ? s.board.map((a) => {
          const proceeds = saleProceeds(s, a, c)
          return { uid: a.uid, cardId: a.cardId, proceeds, enabled: sellDisabledReason(s, a.uid, c) === undefined }
        })
      : [],
    canMove: action && s.board.length > 1,
    rerollCost: cost,
    canReroll: action && canAffordReroll(s, c),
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
