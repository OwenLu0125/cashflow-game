/**
 * Pure, deterministic month engine (GAME_DESIGN §0.1, §2).
 *
 *   newGame(seed, options?)          -> GameState  (month 1 already started)
 *   dispatch(state, action, config?) -> { state, error? }  (never mutates input)
 *   step(state, action, config?)     -> GameState  (same ref on rejection)
 *   createGameStore(seed, options?)  -> { getState, dispatch, subscribe }
 *
 * Idempotency: every action names its `turn`. END_TURN is keyed by turn
 * (lastSettledTurn) and advances the turn, so a repeated END_TURN is rejected
 * with WRONG_TURN and never settles twice. A bought offer slot becomes null, so
 * a repeated BUY_OFFER is rejected. An optional `requestId` de-duplicates any
 * action within a turn (e.g. double-clicked loans / rerolls).
 */
import { DEFAULT_CONFIG, validateConfig } from './config/index.ts'
import { ceilDiv, floorDiv, isMoney } from './money.ts'
import { nextInt, pickWeighted, seedToRngState } from './rng.ts'
import {
  assetSaleChanges, buyDisabledReason, buyPricing, cardDef, countTag,
  creditLimit, eventOptionDisabledReason, expenses, interest, isValidBorrowAmount, isValidRepayAmount,
  passiveBreakdown, phaseDisabledReason, REASON_TO_ERROR_CODE, repayStep, replaceDisabledReason,
  rerollCost, rerollDisabledReason, sellDisabledReason, totalDebt,
} from './selectors.ts'
import type {
  Cycle, DispatchResult, EngineError, EngineErrorCode, EventEffect, GameAction,
  GameConfig, GameState, LoanKind, Money, SettlementReport,
} from './types.ts'

export const SCHEMA_VERSION = 1

export interface NewGameOptions {
  config?: GameConfig
  /** Defaults to the first profession in config. */
  professionId?: string
}

const validated = new WeakSet<GameConfig>()
function ensureValid(c: GameConfig): void {
  if (!validated.has(c)) { validateConfig(c); validated.add(c) }
}

/** Canonical constructor. Month 1 is already started (phase 'action'). */
export function createGame(seed: number | string, options: NewGameOptions = {}): GameState {
  const c = options.config ?? DEFAULT_CONFIG
  ensureValid(c)
  const prof = options.professionId === undefined ? c.professions[0] : c.professions.find((p) => p.id === options.professionId)
  if (!prof) throw new Error(`Unknown professionId: ${options.professionId}`)
  const root = seedToRngState(seed)
  const startExpenses = prof.expenses.reduce((a, e) => a + e.amount, 0)
  const d: GameState = {
    schemaVersion: SCHEMA_VERSION,
    configVersion: c.version,
    seed: String(seed),
    rng: { market: seedToRngState(`${root}:market`), event: seedToRngState(`${root}:event`), cycle: seedToRngState(`${root}:cycle`) },
    turn: 1,
    maxTurns: c.maxTurns,
    phase: 'action',
    status: { kind: 'playing' },
    profession: { id: prof.id, name: prof.name, digitalCashflowPct: prof.digitalCashflowPct },
    salary: prof.salary,
    expenseItems: prof.expenses.map((e) => ({ ...e })),
    expenseDelta: 0,
    expenseFloor: floorDiv(startExpenses * c.expenseFloorPct, 100),
    cash: prof.startingCash,
    loans: [],
    board: [],
    boardSlots: c.boardSlots,
    market: { offers: [], rerollsThisTurn: 0, piles: [[], [], []], discard: [] },
    cycle: { current: 'stable', next: 'stable', monthsInState: 0 },
    event: null,
    pendingPayouts: [],
    winStreak: 0,
    lastSettledTurn: 0,
    lastSettledPassive: 0,
    lastSettlement: null,
    log: [],
    nextUid: 1,
    processedRequestIds: [],
  }
  initDeck(d, c)
  startMonth(d, c)
  return d
}

/** Alias of createGame (kept stable for existing callers). */
export const newGame = createGame

// --- month start -------------------------------------------------------------

function forecast(d: GameState, c: GameConfig): Cycle {
  const { current, monthsInState } = d.cycle
  const t = c.cycleTransition
  let r: number
  if (current === 'stable') {
    const order: Cycle[] = ['stable', 'boom', 'recession']
    ;[r, d.rng.cycle] = pickWeighted(d.rng.cycle, order.map((k) => t.fromStable[k]))
    return order[r]
  }
  if (monthsInState < t.minMonths) return current
  ;[r, d.rng.cycle] = nextInt(d.rng.cycle, 100)
  return r < t.returnToStablePct ? 'stable' : current
}

export const DEFAULT_COPIES = 2

function shuffle(d: GameState, cards: string[]): string[] {
  const a = [...cards]
  for (let i = a.length - 1; i > 0; i--) {
    let j: number
    ;[j, d.rng.market] = nextInt(d.rng.market, i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function initDeck(d: GameState, c: GameConfig): void {
  for (const tier of [1, 2, 3] as const) {
    const ids = c.cards
      .filter((x) => x.tier === tier)
      .flatMap((x) => Array.from({ length: x.copies ?? (x.unique ? 1 : DEFAULT_COPIES) }, () => x.id))
    d.market.piles[tier - 1] = shuffle(d, ids)
  }
}

/** Return a card to the discard pile (tier-0 event cards just leave the game). */
function discard(d: GameState, c: GameConfig, cardId: string): void {
  if (cardDef(cardId, c).tier > 0) d.market.discard.push({ cardId, turn: d.turn })
}

/** Pop one card of `tier`; reshuffle that tier's older discards only when its pile is empty. */
function drawFromTier(d: GameState, c: GameConfig, tier: number): string | null {
  const pile = d.market.piles[tier - 1]
  if (pile.length === 0) {
    const back = d.market.discard.filter((x) => x.turn < d.turn && cardDef(x.cardId, c).tier === tier)
    if (back.length === 0) return null
    d.market.discard = d.market.discard.filter((x) => !back.includes(x))
    d.market.piles[tier - 1] = shuffle(d, back.map((x) => x.cardId))
  }
  return d.market.piles[tier - 1].pop() ?? null
}

function drawOffers(d: GameState, c: GameConfig): string[] {
  const tw = c.tierWeights.find((t) => d.turn >= t.fromTurn && d.turn <= t.toTurn)!
  const offers: string[] = []
  for (let i = 0; i < c.marketOffers; i++) {
    let tierIdx: number
    ;[tierIdx, d.rng.market] = pickWeighted(d.rng.market, tw.weights)
    // If the chosen tier is exhausted, fall back to the other tiers in order 1→3.
    const order = [tierIdx + 1, 1, 2, 3].filter((t, k, arr) => arr.indexOf(t) === k)
    let card: string | null = null
    for (const t of order) if ((card = drawFromTier(d, c, t)) !== null) break
    if (card !== null) offers.push(card)
  }
  return offers
}

/** Take a specific card out of its pile (used for the fixed first-month market). */
function takeFromPile(d: GameState, c: GameConfig, cardId: string): void {
  const pile = d.market.piles[cardDef(cardId, c).tier - 1]
  const i = pile.lastIndexOf(cardId)
  if (i >= 0) pile.splice(i, 1)
}

function conditionMet(d: GameState, c: GameConfig, cond: NonNullable<GameConfig['events'][number]['condition']>): boolean {
  if (cond.type === 'hasTag') return countTag(d, cond.tag, c) > 0
  if (cond.type === 'minCash') return d.cash >= cond.amount
  return d.lastSettledPassive >= cond.amount
}

function startMonth(d: GameState, c: GameConfig): void {
  // 1. cycle: the forecast becomes current; month 1 is fixed stable.
  if (d.turn === 1) d.cycle = { current: 'stable', next: 'stable', monthsInState: 1 }
  else {
    const prev = d.cycle.current
    d.cycle.current = d.cycle.next
    d.cycle.monthsInState = d.cycle.current === prev ? d.cycle.monthsInState + 1 : 1
  }
  d.cycle.next = forecast(d, c)
  // 2. market (last month's unbought offers were discarded at settlement)
  d.market.rerollsThisTurn = 0
  if (d.turn === 1) {
    for (const id of c.firstMonthMarket) takeFromPile(d, c, id)
    d.market.offers = [...c.firstMonthMarket]
  } else d.market.offers = drawOffers(d, c)
  d.processedRequestIds = []
  // 3. event (ineligible events are excluded = "redraw")
  d.event = null
  d.phase = 'action'
  if (d.turn < c.eventsFromTurn) return
  const eligible = c.events.filter((e) => !e.condition || conditionMet(d, c, e.condition))
  if (!eligible.length) return
  let i: number
  ;[i, d.rng.event] = pickWeighted(d.rng.event, eligible.map((e) => e.weight))
  const ev = eligible[i]
  d.event = { eventId: ev.id, optionId: null, resolved: false, cash: 0 }
  if (ev.type === 'choice') d.phase = 'event'
  else {
    for (const fx of ev.effects ?? []) applyEffect(d, c, fx)
    d.event.resolved = true
  }
}

function applyEffect(d: GameState, c: GameConfig, fx: EventEffect): void {
  const ev = d.event!
  switch (fx.type) {
    case 'cash': ev.cash += fx.amount; break
    case 'cashSalaryMultiple': ev.cash += d.salary * fx.times; break
    case 'salaryRaise': d.salary = floorDiv(d.salary * (100 + fx.pct), 100 * fx.roundTo) * fx.roundTo; break
    case 'expensePermanent': d.expenseDelta += fx.amount; break
    case 'cashPerTag': ev.cash += fx.amount * countTag(d, fx.tag, c); break
    case 'loseCardElseCash': {
      const owned = d.board.find((a) => a.cardId === fx.cardId)
      if (owned) { removeAsset(d, owned.uid); discard(d, c, owned.cardId) }
      else ev.cash += fx.amount
      break
    }
    case 'passiveTax': ev.cash -= floorDiv(d.lastSettledPassive * fx.pct, 100); break
    case 'gamble':
      ev.cash -= fx.cost
      d.pendingPayouts.push({ dueTurn: d.turn + 1, payouts: [...fx.payouts] })
      break
    case 'gainCard': {
      const def = cardDef(fx.cardId, c)
      d.board.push({ uid: newUid(d, 'A'), cardId: def.id, boughtTurn: d.turn, purchasePrice: def.price, loanId: null })
      break
    }
  }
}

// --- helpers -----------------------------------------------------------------

function newUid(d: GameState, prefix: string): string {
  const id = `${prefix}${d.nextUid}`
  d.nextUid += 1
  return id
}

function removeAsset(d: GameState, uid: string): void {
  const a = d.board.find((x) => x.uid === uid)
  d.board = d.board.filter((x) => x.uid !== uid)
  if (a?.loanId) d.loans = d.loans.filter((l) => l.id !== a.loanId)
}

/** Personal and emergency loans are each merged into one line. */
function addLoan(d: GameState, kind: Exclude<LoanKind, 'asset'>, amount: Money, rateBp: number): void {
  const existing = d.loans.find((l) => l.kind === kind)
  if (existing) existing.principal += amount
  else d.loans.push({ id: newUid(d, 'L'), kind, principal: amount, rateBp, assetUid: null })
  d.cash += amount
}

const err = (code: EngineErrorCode, message: string): EngineError => ({ code, message })

// --- actions -----------------------------------------------------------------

type A<T extends GameAction['type']> = Extract<GameAction, { type: T }>

function phaseError(s: GameState, type: GameAction['type']): EngineError {
  return err(REASON_TO_ERROR_CODE.wrong_phase, `${type} not allowed in ${s.phase}`)
}

function resolveEvent(d: GameState, a: A<'RESOLVE_EVENT'>, c: GameConfig): EngineError | null {
  const ev = d.event
  const def = ev && c.events.find((e) => e.id === ev.eventId)
  const opt = def?.options?.find((o) => o.id === a.optionId)
  if (!ev || !opt) return err(REASON_TO_ERROR_CODE.not_found, `Unknown event option ${a.optionId}`)
  const reason = eventOptionDisabledReason(d, opt)
  if (reason) return err(REASON_TO_ERROR_CODE[reason], `Option ${opt.id} is not available`)
  for (const fx of opt.effects) applyEffect(d, c, fx)
  ev.optionId = opt.id
  ev.resolved = true
  d.phase = 'action'
  return null
}

const purchaseErrorMessage = {
  bad_index: 'Bad offerIndex',
  sold_out: 'Offer already bought this month',
  board_full: 'Asset board is full; sell first',
  unique_owned: 'That card is limited to 1',
  insufficient_cash: 'Not enough cash for the down payment',
  credit_limit: 'Asset loan exceeds credit limit',
}

function buyOffer(d: GameState, a: A<'BUY_OFFER'>, c: GameConfig): EngineError | null {
  const reason = buyDisabledReason(d, a.offerIndex, c)
  if (reason === 'wrong_phase') return phaseError(d, a.type)
  if (reason) return err(REASON_TO_ERROR_CODE[reason], purchaseErrorMessage[reason])
  applyPurchase(d, a.offerIndex, c)
  return null
}

function applyPurchase(d: GameState, offerIndex: number, c: GameConfig): void {
  const cardId = d.market.offers[offerIndex]!
  const def = cardDef(cardId, c)
  const { purchasePrice, downPayment, loan } = buyPricing(d, def, c)
  const uid = newUid(d, 'A')
  let loanId: string | null = null
  if (loan > 0) {
    loanId = newUid(d, 'L')
    d.loans.push({ id: loanId, kind: 'asset', principal: loan, rateBp: c.assetLoanRateBp, assetUid: uid })
  }
  d.cash -= downPayment
  d.board.push({ uid, cardId, boughtTurn: d.turn, purchasePrice, loanId })
  d.market.offers[offerIndex] = null
}

function saleErrorMessage(reason: 'not_found' | 'same_month' | 'insufficient_cash', uid: string): string {
  if (reason === 'not_found') return `Unknown asset ${uid}`
  if (reason === 'same_month') return 'Cannot sell in the month of purchase'
  return 'Not enough cash to cover the loan shortfall'
}

function sellAsset(d: GameState, a: A<'SELL_ASSET'>, c: GameConfig): EngineError | null {
  const reason = sellDisabledReason(d, a.uid, c)
  if (reason === 'wrong_phase') return phaseError(d, a.type)
  if (reason) return err(REASON_TO_ERROR_CODE[reason], saleErrorMessage(reason, a.uid))
  applySale(d, a.uid, c)
  return null
}

function applySale(d: GameState, uid: string, c: GameConfig): void {
  const asset = d.board.find((x) => x.uid === uid)!
  Object.assign(d, assetSaleChanges(d, asset, c))
  discard(d, c, asset.cardId)
}

function replaceAsset(d: GameState, a: A<'REPLACE_ASSET'>, c: GameConfig): EngineError | null {
  const reason = replaceDisabledReason(d, a.uid, a.offerIndex, c)
  if (reason === 'wrong_phase') return phaseError(d, a.type)
  if (reason) {
    if (reason === 'not_found' || reason === 'same_month') return err(REASON_TO_ERROR_CODE[reason], saleErrorMessage(reason, a.uid))
    if (reason === 'insufficient_cash') return err(REASON_TO_ERROR_CODE[reason], 'Not enough cash to cover the replacement')
    return err(REASON_TO_ERROR_CODE[reason], purchaseErrorMessage[reason])
  }
  applySale(d, a.uid, c)
  applyPurchase(d, a.offerIndex, c)
  return null
}

function moveAsset(d: GameState, a: A<'MOVE_ASSET'>): EngineError | null {
  const from = d.board.findIndex((x) => x.uid === a.uid)
  if (from < 0) return err('INVALID_ACTION', `Unknown asset ${a.uid}`)
  if (!Number.isInteger(a.toIndex) || a.toIndex < 0 || a.toIndex >= d.board.length) return err('INVALID_ACTION', 'Bad toIndex')
  const [item] = d.board.splice(from, 1)
  d.board.splice(a.toIndex, 0, item)
  return null
}

function takeLoan(d: GameState, a: A<'TAKE_LOAN'>, c: GameConfig): EngineError | null {
  const step = c.personalLoan.step
  if (!isMoney(a.amount) || a.amount <= 0 || a.amount % step !== 0) return err('INVALID_ACTION', `Loan must be a positive multiple of ${step}`)
  if (!isValidBorrowAmount(d, a.amount, c)) return err('CREDIT_LIMIT', 'Exceeds credit limit')
  addLoan(d, 'personal', a.amount, c.personalLoan.rateBp)
  return null
}

function repayLoan(d: GameState, a: A<'REPAY_LOAN'>, c: GameConfig): EngineError | null {
  const loan = d.loans.find((l) => l.id === a.loanId)
  if (!loan) return err('INVALID_ACTION', `Unknown loan ${a.loanId}`)
  if (loan.kind === 'asset') return err('NOT_ALLOWED', 'Asset loans are repaid by selling the asset')
  const step = repayStep(loan, c)
  if (isValidRepayAmount(loan, d.cash, a.amount, c)) {
    /* ok */
  } else if (isValidRepayAmount(loan, loan.principal + d.cash, a.amount, c) && a.amount > d.cash) {
    return err('INSUFFICIENT_CASH', 'Not enough cash')
  } else {
    return err('INVALID_ACTION', `Repay a multiple of ${step} or the full principal`)
  }
  d.cash -= a.amount
  loan.principal -= a.amount
  if (loan.principal === 0) d.loans = d.loans.filter((l) => l.id !== loan.id)
  return null
}

function reroll(d: GameState, c: GameConfig): EngineError | null {
  const cost = rerollCost(d, c)
  const reason = rerollDisabledReason(d, c)
  if (reason) return err(REASON_TO_ERROR_CODE[reason], `Reroll costs ${cost}`)
  d.cash -= cost
  for (const id of d.market.offers) if (id !== null) discard(d, c, id)
  d.market.offers = drawOffers(d, c)
  d.market.rerollsThisTurn += 1
  return null
}

/** GAME_DESIGN §2 steps 1–9 (+ D-005: win check uses baseline = stable-cycle passive). */
function endTurn(d: GameState, c: GameConfig): EngineError | null {
  if (d.lastSettledTurn >= d.turn) return err('DUPLICATE_REQUEST', 'Month already settled')
  const pb = passiveBreakdown(d, c)
  const baseline = passiveBreakdown({ ...d, cycle: { ...d.cycle, current: 'stable' } }, c).passive
  const exp = expenses(d, c)
  const int = interest(d)
  const total = exp + int
  let payout = 0
  for (const p of d.pendingPayouts.filter((x) => x.dueTurn === d.turn)) {
    let k: number
    ;[k, d.rng.event] = nextInt(d.rng.event, p.payouts.length)
    payout += p.payouts[k]
  }
  d.pendingPayouts = d.pendingPayouts.filter((x) => x.dueTurn > d.turn)
  const eventCash = d.event?.cash ?? 0
  const cashBefore = d.cash
  d.cash += d.salary + pb.passive - total + eventCash + payout

  let emergencyLoan = 0
  let bankrupt = false
  if (d.cash < 0) {
    const step = c.emergencyLoan.step
    const needed = ceilDiv(-d.cash, step) * step
    if (totalDebt(d) + needed <= creditLimit(d, c)) {
      addLoan(d, 'emergency', needed, c.emergencyLoan.rateBp)
      emergencyLoan = needed
    } else bankrupt = true
  }
  const winConditionMet = !bankrupt && baseline >= total
  d.winStreak = winConditionMet ? d.winStreak + 1 : 0
  const report: SettlementReport = {
    turn: d.turn, cycle: d.cycle.current, salary: d.salary, passive: pb.passive, baselinePassive: baseline,
    base: pb.base, mult: pb.mult, expenses: exp, interest: int, totalExpense: total, eventCash, payout,
    cashBefore, emergencyLoan, cashAfter: d.cash, winConditionMet,
  }
  d.lastSettlement = report
  d.log.push(report)
  d.lastSettledTurn = d.turn
  d.lastSettledPassive = pb.passive

  if (bankrupt) d.status = { kind: 'lost', turn: d.turn, reason: 'bankrupt' }
  else if (d.winStreak >= c.winStreakRequired) d.status = { kind: 'won', turn: d.turn }
  else if (d.turn >= d.maxTurns) d.status = { kind: 'lost', turn: d.turn, reason: 'timeout' }

  if (d.status.kind !== 'playing') {
    d.phase = 'ended'
    return null
  }
  for (const id of d.market.offers) if (id !== null) discard(d, c, id)
  d.market.offers = []
  d.turn += 1
  startMonth(d, c)
  return null
}

const ACTION_PHASE: Record<GameAction['type'], 'event' | 'action'> = {
  RESOLVE_EVENT: 'event', BUY_OFFER: 'action', SELL_ASSET: 'action', REPLACE_ASSET: 'action', MOVE_ASSET: 'action',
  TAKE_LOAN: 'action', REPAY_LOAN: 'action', REROLL_MARKET: 'action', END_TURN: 'action',
}

export function dispatch(state: GameState, action: GameAction, config: GameConfig = DEFAULT_CONFIG): DispatchResult {
  if (!action || typeof action !== 'object' || !(action.type in ACTION_PHASE))
    return { state, error: err('INVALID_ACTION', `Unknown action ${(action as { type?: unknown })?.type}`) }
  const phaseReason = phaseDisabledReason(state, ACTION_PHASE[action.type])
  if (phaseReason === 'game_over') return { state, error: err(REASON_TO_ERROR_CODE[phaseReason], 'The game has ended') }
  if (action.turn !== state.turn) return { state, error: err('WRONG_TURN', `Action for turn ${action.turn}, game is on ${state.turn}`) }
  if (phaseReason) return { state, error: phaseError(state, action.type) }
  if (action.requestId && state.processedRequestIds.includes(action.requestId))
    return { state, error: err('DUPLICATE_REQUEST', `requestId ${action.requestId} already applied`) }
  const d = structuredClone(state)
  let e: EngineError | null
  switch (action.type) {
    case 'RESOLVE_EVENT': e = resolveEvent(d, action, config); break
    case 'BUY_OFFER': e = buyOffer(d, action, config); break
    case 'SELL_ASSET': e = sellAsset(d, action, config); break
    case 'REPLACE_ASSET': e = replaceAsset(d, action, config); break
    case 'MOVE_ASSET': e = moveAsset(d, action); break
    case 'TAKE_LOAN': e = takeLoan(d, action, config); break
    case 'REPAY_LOAN': e = repayLoan(d, action, config); break
    case 'REROLL_MARKET': e = reroll(d, config); break
    case 'END_TURN': e = endTurn(d, config); break
  }
  if (e) return { state, error: e }
  if (action.requestId && d.turn === state.turn) d.processedRequestIds.push(action.requestId)
  return { state: d }
}

/** `dispatch` without the error channel (ARCHITECTURE.md `step(state, action)`). */
export function step(state: GameState, action: GameAction, config: GameConfig = DEFAULT_CONFIG): GameState {
  return dispatch(state, action, config).state
}

export interface GameStore {
  getState(): GameState
  dispatch(action: GameAction): DispatchResult
  /** Called after each accepted action. Returns unsubscribe. */
  subscribe(listener: (state: GameState) => void): () => void
}

export function createGameStore(seed: number | string, options: NewGameOptions = {}): GameStore {
  const config = options.config ?? DEFAULT_CONFIG
  let state = newGame(seed, options)
  const listeners = new Set<(s: GameState) => void>()
  return {
    getState: () => state,
    dispatch(action) {
      const r = dispatch(state, action, config)
      if (!r.error) {
        state = r.state
        for (const l of [...listeners]) l(state)
      }
      return r
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}
