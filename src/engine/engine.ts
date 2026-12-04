/**
 * Pure, deterministic turn engine.
 *
 *   newGame(seed, options?)          -> GameState
 *   dispatch(state, action, config?) -> { state, error? }   (never mutates input)
 *   step(state, action, config?)     -> GameState           (same ref on rejection)
 *   createGameStore(seed, options?)  -> { getState, dispatch, subscribe }
 *
 * Idempotency: every action names its `turn`; the phase machine only accepts
 * each action type in its own phase, so a repeated DRAW/CHOOSE/SETTLE for the
 * same turn is rejected (WRONG_PHASE / WRONG_TURN) and can never double-apply.
 * Loan actions are allowed several times per turn and are de-duplicated by
 * their required `requestId`.
 */
import { DEFAULT_CONFIG, validateConfig } from './config/index.ts'
import { ceilDiv, isMoney } from './money.ts'
import { nextInt, pickWeighted, seedToRngState } from './rng.ts'
import {
  bankDebt,
  bankLoan,
  eventChoices,
  loanPayments,
  opportunityChoices,
  passiveIncome,
} from './selectors.ts'
import type {
  DispatchResult,
  EngineError,
  EngineErrorCode,
  GameAction,
  GameConfig,
  GamePhase,
  GameState,
  Money,
} from './types.ts'

export const SCHEMA_VERSION = 1

export interface NewGameOptions {
  config?: GameConfig
  /** Pick a profession; otherwise chosen by the seeded RNG. */
  professionId?: string
}

const validated = new WeakSet<GameConfig>()
function ensureValid(config: GameConfig): void {
  if (validated.has(config)) return
  validateConfig(config)
  validated.add(config)
}

export function newGame(seed: number | string, options: NewGameOptions = {}): GameState {
  const config = options.config ?? DEFAULT_CONFIG
  ensureValid(config)
  let rng = seedToRngState(seed)
  let profession = config.professions[0]
  if (options.professionId !== undefined) {
    const found = config.professions.find((p) => p.id === options.professionId)
    if (!found) throw new Error(`Unknown professionId: ${options.professionId}`)
    profession = found
  } else {
    let i: number
    ;[i, rng] = nextInt(rng, config.professions.length)
    profession = config.professions[i]
  }
  const loans = profession.startingLoans.map((l, i) => ({
    id: `L${i + 1}`,
    kind: 'starting' as const,
    name: l.name,
    principal: l.principal,
    monthlyRateBps: l.monthlyRateBps,
    assetId: null,
  }))
  return {
    schemaVersion: SCHEMA_VERSION,
    configVersion: config.version,
    seed: String(seed),
    rngState: rng,
    turn: 1,
    phase: 'draw',
    status: { kind: 'playing' },
    profession: { id: profession.id, name: profession.name },
    salary: profession.salary,
    livingExpenses: profession.livingExpenses,
    cash: profession.startingCash,
    assets: [],
    loans,
    hand: { event: null, opportunity: null },
    pendingChoice: null,
    winStreak: 0,
    rules: {
      maxTurns: config.maxTurns,
      winStreakRequired: config.winStreakRequired,
      bankLoanStep: config.bankLoan.step,
      bankLoanRateBps: config.bankLoan.monthlyRateBps,
      bankLoanLimit: profession.salary * config.bankLoan.maxPrincipalSalaryMultiple,
    },
    nextId: loans.length + 1,
    processedRequestIds: [],
    lastSettlement: null,
    history: [],
  }
}

// ---------------------------------------------------------------------------

const err = (code: EngineErrorCode, message: string): EngineError => ({ code, message })

const PHASE_OF: Record<GameAction['type'], readonly GamePhase[]> = {
  DRAW_CARDS: ['draw'],
  CHOOSE: ['choose'],
  SETTLE: ['settle'],
  TAKE_LOAN: ['draw', 'choose'],
  REPAY_LOAN: ['draw', 'choose'],
}

function newId(d: GameState, prefix: string): string {
  const id = `${prefix}${d.nextId}`
  d.nextId += 1
  return id
}

/** Add `amount` to the single merged bank loan (creates it if needed). */
function addBankLoan(d: GameState, amount: Money): void {
  const existing = bankLoan(d)
  if (existing) existing.principal += amount
  else
    d.loans.push({
      id: newId(d, 'L'),
      kind: 'bank',
      name: '銀行貸款',
      principal: amount,
      monthlyRateBps: d.rules.bankLoanRateBps,
      assetId: null,
    })
  d.cash += amount
}

type Reducer<A extends GameAction> = (d: GameState, a: A, config: GameConfig) => EngineError | null

const draw: Reducer<Extract<GameAction, { type: 'DRAW_CARDS' }>> = (d, _a, config) => {
  let rng = d.rngState
  let ei: number
  let oi: number
  ;[ei, rng] = pickWeighted(rng, config.eventCards.map((c) => c.weight))
  ;[oi, rng] = pickWeighted(rng, config.opportunityCards.map((c) => c.weight))
  d.rngState = rng
  d.hand = {
    event: structuredClone(config.eventCards[ei]),
    opportunity: structuredClone(config.opportunityCards[oi]),
  }
  d.phase = 'choose'
  return null
}

const choose: Reducer<Extract<GameAction, { type: 'CHOOSE' }>> = (d, a) => {
  const ev = d.hand.event
  const op = d.hand.opportunity
  if (!ev || !op) return err('INVALID_ACTION', 'No cards in hand')
  const evChoice = eventChoices(d).find((c) => c.id === a.eventOptionId)
  const opChoice = opportunityChoices(d).find((c) => c.id === a.opportunityOptionId)
  if (!evChoice) return err('INVALID_CHOICE', `Unknown event option ${a.eventOptionId}`)
  if (!opChoice) return err('INVALID_CHOICE', `Unknown opportunity option ${a.opportunityOptionId}`)
  if (!evChoice.enabled) return err('CHOICE_UNAVAILABLE', `Event option ${evChoice.id}: ${evChoice.disabledReason}`)
  if (!opChoice.enabled) return err('CHOICE_UNAVAILABLE', `Opportunity option ${opChoice.id}: ${opChoice.disabledReason}`)

  // Opportunity first (its availability was shown against current cash), then the event.
  const offer = op.offer
  if (opChoice.id === 'buy' && offer.type === 'buyAsset') {
    const t = offer.asset
    const assetId = newId(d, 'A')
    const mortgage = t.price - t.downPayment
    let loanId: string | null = null
    if (mortgage > 0) {
      loanId = newId(d, 'L')
      d.loans.push({
        id: loanId, kind: 'mortgage', name: `${t.name} 房貸`,
        principal: mortgage, monthlyRateBps: t.mortgageRateBps, assetId,
      })
    }
    d.cash -= t.downPayment
    d.assets.push({
      id: assetId, templateId: t.id, kind: t.kind, name: t.name,
      purchasePrice: t.price, downPayment: t.downPayment, monthlyIncome: t.monthlyIncome,
      loanId, acquiredTurn: d.turn,
    })
  } else if (opChoice.id.startsWith('sell:') && offer.type === 'buyer') {
    const assetId = opChoice.id.slice('sell:'.length)
    const asset = d.assets.find((x) => x.id === assetId)
    if (!asset) return err('INVALID_CHOICE', `Unknown asset ${assetId}`)
    d.cash += opChoice.cashDelta // floor(price × bps) − mortgage, from saleProceeds
    d.assets = d.assets.filter((x) => x.id !== assetId)
    d.loans = d.loans.filter((l) => l.id !== asset.loanId)
  }

  const option = ev.options.find((o) => o.id === evChoice.id)!
  for (const e of option.effects) {
    if (e.type === 'cash') d.cash += e.amount
    else if (e.type === 'expenseChange') d.livingExpenses = Math.max(0, d.livingExpenses + e.amount)
    else if (e.type === 'salaryChange') d.salary = Math.max(0, d.salary + e.amount)
    else addBankLoan(d, e.amount)
  }
  d.pendingChoice = { eventOptionId: evChoice.id, opportunityOptionId: opChoice.id }
  d.phase = 'settle'
  return null
}

const settle: Reducer<Extract<GameAction, { type: 'SETTLE' }>> = (d) => {
  const passive = passiveIncome(d)
  const payments = loanPayments(d)
  const cashflow = d.salary + passive - d.livingExpenses - payments
  const cashBefore = d.cash
  d.cash += cashflow

  // Cash < 0: the bank covers it automatically if it can; otherwise bankrupt.
  let emergencyLoan = 0
  let bankrupt = false
  if (d.cash < 0) {
    const step = d.rules.bankLoanStep
    const needed = ceilDiv(-d.cash, step) * step
    if (bankDebt(d) + needed <= d.rules.bankLoanLimit) {
      addBankLoan(d, needed)
      emergencyLoan = needed
    } else {
      bankrupt = true
    }
  }

  // Win check uses the statement that was just settled.
  const winConditionMet = !bankrupt && passive >= d.livingExpenses + payments
  d.winStreak = winConditionMet ? d.winStreak + 1 : 0
  const report = {
    turn: d.turn, salary: d.salary, passiveIncome: passive, livingExpenses: d.livingExpenses,
    loanPayments: payments, cashflow, cashBefore, emergencyLoan, cashAfter: d.cash, winConditionMet,
  }
  d.lastSettlement = report
  d.history.push({
    turn: d.turn,
    eventCardId: d.hand.event?.id ?? '',
    eventOptionId: d.pendingChoice?.eventOptionId ?? '',
    opportunityCardId: d.hand.opportunity?.id ?? '',
    opportunityOptionId: d.pendingChoice?.opportunityOptionId ?? '',
    settlement: report,
  })

  // checkEnd
  if (bankrupt) d.status = { kind: 'lost', turn: d.turn, reason: 'bankrupt' }
  else if (d.winStreak >= d.rules.winStreakRequired)
    d.status = { kind: 'won', turn: d.turn, reason: 'passive_income_covers_expenses' }
  else if (d.turn >= d.rules.maxTurns) d.status = { kind: 'lost', turn: d.turn, reason: 'out_of_time' }

  if (d.status.kind !== 'playing') {
    d.phase = 'ended'
  } else {
    d.turn += 1
    d.phase = 'draw'
    d.hand = { event: null, opportunity: null }
    d.pendingChoice = null
    d.processedRequestIds = []
  }
  return null
}

const takeLoan: Reducer<Extract<GameAction, { type: 'TAKE_LOAN' }>> = (d, a) => {
  if (!isMoney(a.amount) || a.amount <= 0 || a.amount % d.rules.bankLoanStep !== 0)
    return err('INVALID_ACTION', `Loan amount must be a positive multiple of ${d.rules.bankLoanStep}`)
  if (bankDebt(d) + a.amount > d.rules.bankLoanLimit) return err('LOAN_LIMIT', 'Bank loan limit exceeded')
  addBankLoan(d, a.amount)
  return null
}

const repayLoan: Reducer<Extract<GameAction, { type: 'REPAY_LOAN' }>> = (d, a) => {
  const loan = d.loans.find((l) => l.id === a.loanId)
  if (!loan) return err('UNKNOWN_LOAN', `Unknown loan ${a.loanId}`)
  if (loan.kind === 'mortgage') return err('INVALID_ACTION', 'Mortgages are repaid by selling the asset')
  if (!isMoney(a.amount) || a.amount <= 0 || a.amount > loan.principal)
    return err('INVALID_ACTION', 'Repay amount must be a positive integer ≤ principal')
  if (a.amount > d.cash) return err('INSUFFICIENT_CASH', 'Not enough cash to repay')
  d.cash -= a.amount
  loan.principal -= a.amount
  if (loan.principal === 0) d.loans = d.loans.filter((l) => l.id !== loan.id)
  return null
}

function validateEnvelope(state: GameState, action: GameAction): EngineError | null {
  if (!action || typeof action !== 'object' || !(action.type in PHASE_OF))
    return err('INVALID_ACTION', `Unknown action type ${(action as { type?: unknown })?.type}`)
  if (state.status.kind !== 'playing') return err('GAME_OVER', 'The game has ended')
  if (action.turn !== state.turn) return err('WRONG_TURN', `Action for turn ${action.turn}, game is on turn ${state.turn}`)
  if (!PHASE_OF[action.type].includes(state.phase))
    return err('WRONG_PHASE', `${action.type} not allowed in phase ${state.phase}`)
  if ((action.type === 'TAKE_LOAN' || action.type === 'REPAY_LOAN') && !action.requestId)
    return err('INVALID_ACTION', `${action.type} requires a requestId`)
  if (action.requestId && state.processedRequestIds.includes(action.requestId))
    return err('DUPLICATE_REQUEST', `requestId ${action.requestId} already applied`)
  return null
}

export function dispatch(state: GameState, action: GameAction, config: GameConfig = DEFAULT_CONFIG): DispatchResult {
  const envelopeError = validateEnvelope(state, action)
  if (envelopeError) return { state, error: envelopeError }
  const d = structuredClone(state)
  let error: EngineError | null
  switch (action.type) {
    case 'DRAW_CARDS': error = draw(d, action, config); break
    case 'CHOOSE': error = choose(d, action, config); break
    case 'SETTLE': error = settle(d, action, config); break
    case 'TAKE_LOAN': error = takeLoan(d, action, config); break
    case 'REPAY_LOAN': error = repayLoan(d, action, config); break
  }
  if (error) return { state, error }
  // SETTLE clears the list when it advances the turn; record only same-turn ids.
  if (action.requestId && d.turn === state.turn) d.processedRequestIds.push(action.requestId)
  return { state: d }
}

/** `dispatch` without the error channel (ARCHITECTURE.md `step`). */
export function step(state: GameState, action: GameAction, config: GameConfig = DEFAULT_CONFIG): GameState {
  return dispatch(state, action, config).state
}

export interface GameStore {
  getState(): GameState
  dispatch(action: GameAction): DispatchResult
  /** Called after every accepted action. Returns an unsubscribe function. */
  subscribe(listener: (state: GameState) => void): () => void
}

export function createGameStore(seed: number | string, options: NewGameOptions = {}): GameStore {
  const config = options.config ?? DEFAULT_CONFIG
  let state = newGame(seed, options)
  const listeners = new Set<(s: GameState) => void>()
  return {
    getState: () => state,
    dispatch(action) {
      const result = dispatch(state, action, config)
      if (!result.error) {
        state = result.state
        for (const l of [...listeners]) l(state)
      }
      return result
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}
