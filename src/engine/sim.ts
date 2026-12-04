/**
 * Headless simulation for balance checks (no UI). Policies are plain functions
 * that pick actions from `availableActions`; the engine enforces all rules.
 */
import { DEFAULT_CONFIG } from './config/index.ts'
import { dispatch, newGame } from './engine.ts'
import { availableActions, bankDebt, bankLoan, financialStatement } from './selectors.ts'
import type { GameAction, GameConfig, GameState, LoseReason } from './types.ts'

/** Returns the next action, or null to fall back to "default choice then settle". */
export type Policy = (state: GameState) => GameAction | null

/** Draw, take event option[0] and pass, settle. Never borrows or buys. */
export const endTurnOnlyPolicy: Policy = () => null

/**
 * "Reasonable play" heuristic: buy assets whose income beats their interest,
 * borrow the gap for a good deal, pay off the bank when cash-rich, prefer
 * cheaper event options, sell only at a big gain early enough to redeploy.
 */
export const heuristicPolicy: Policy = (s) => {
  const av = availableActions(s)
  const fs = financialStatement(s)
  const reserve = Math.max(0, fs.totalExpenses - fs.totalIncome) + s.rules.bankLoanStep
  const remaining = s.rules.maxTurns - s.turn + 1
  if (s.phase === 'draw') {
    const bank = bankLoan(s)
    const spare = s.cash - reserve * 2
    if (bank && spare >= s.rules.bankLoanStep)
      return { type: 'REPAY_LOAN', turn: s.turn, loanId: bank.id, amount: Math.min(bank.principal, spare), requestId: `repay-${s.turn}` }
    return null
  }
  if (s.phase !== 'choose') return null
  // Event: maximise cash now minus monthly cost over the remaining months.
  const ev = [...av.eventOptions]
    .filter((c) => c.enabled)
    .sort((a, b) =>
      (b.cashDelta + (b.salaryDelta - b.expenseDelta) * remaining) -
      (a.cashDelta + (a.salaryDelta - a.expenseDelta) * remaining))[0]
  let op = av.opportunityOptions.find((c) => c.id === 'pass') ?? av.opportunityOptions[0]
  const buy = av.opportunityOptions.find((c) => c.id === 'buy')
  if (buy && buy.passiveIncomeDelta - buy.expenseDelta > 0) {
    const need = -buy.cashDelta
    if (s.cash >= need) op = buy
    else {
      const gap = Math.ceil((need - s.cash) / s.rules.bankLoanStep) * s.rules.bankLoanStep
      const netAfterLoan = buy.passiveIncomeDelta - buy.expenseDelta - Math.ceil((gap * s.rules.bankLoanRateBps) / 10_000)
      if (gap <= av.loan.maxBorrow && netAfterLoan > 0 && !s.processedRequestIds.includes(`gap-${s.turn}`))
        return { type: 'TAKE_LOAN', turn: s.turn, amount: gap, requestId: `gap-${s.turn}` }
    }
  }
  const sell = av.opportunityOptions
    .filter((c) => c.id.startsWith('sell:') && remaining >= 6)
    .sort((a, b) => b.cashDelta - a.cashDelta)[0]
  if (sell && sell.cashDelta > 0 && sell.cashDelta >= (sell.expenseDelta - sell.passiveIncomeDelta) * -24) op = sell
  return { type: 'CHOOSE', turn: s.turn, eventOptionId: ev.id, opportunityOptionId: op.id }
}

export interface GameOutcome {
  seed: string
  result: 'won' | LoseReason
  turns: number
  finalState: GameState
}

export function playGame(seed: string, policy: Policy, config: GameConfig = DEFAULT_CONFIG): GameOutcome {
  let s = newGame(seed, { config })
  for (let guard = 0; s.status.kind === 'playing' && guard < 10_000; guard++) {
    let action = policy(s)
    if (!action) {
      if (s.phase === 'draw') action = { type: 'DRAW_CARDS', turn: s.turn }
      else if (s.phase === 'choose') {
        const av = availableActions(s)
        const op = av.opportunityOptions.find((c) => c.id === 'pass') ?? av.opportunityOptions[0]
        action = { type: 'CHOOSE', turn: s.turn, eventOptionId: av.eventOptions[0].id, opportunityOptionId: op.id }
      } else action = { type: 'SETTLE', turn: s.turn }
    }
    const r = dispatch(s, action, config)
    if (r.error) {
      // A policy mistake must not stall the sim: fall back to the default action once.
      const fallback = policy === endTurnOnlyPolicy ? null : endTurnOnlyPolicy(s)
      if (fallback) s = dispatch(s, fallback, config).state
      else {
        const def = playDefault(s, config)
        if (def === s) throw new Error(`sim stalled: ${r.error.code} ${r.error.message}`)
        s = def
      }
    } else s = r.state
  }
  const st = s.status
  return {
    seed,
    result: st.kind === 'won' ? 'won' : st.kind === 'lost' ? st.reason : 'out_of_time',
    turns: s.turn,
    finalState: s,
  }
}

function playDefault(s: GameState, config: GameConfig): GameState {
  if (s.phase === 'draw') return dispatch(s, { type: 'DRAW_CARDS', turn: s.turn }, config).state
  if (s.phase === 'choose') {
    const av = availableActions(s)
    const op = av.opportunityOptions.find((c) => c.id === 'pass') ?? av.opportunityOptions[0]
    return dispatch(s, { type: 'CHOOSE', turn: s.turn, eventOptionId: av.eventOptions[0].id, opportunityOptionId: op.id }, config).state
  }
  return dispatch(s, { type: 'SETTLE', turn: s.turn }, config).state
}

export interface SimReport {
  games: number
  winRate: number
  avgTurns: number
  avgWinTurn: number | null
  outcomes: Record<'won' | LoseReason, number>
  avgFinalBankDebt: number
}

export function simulate(policy: Policy, games: number, seedPrefix = 'sim', config: GameConfig = DEFAULT_CONFIG): SimReport {
  const outcomes: SimReport['outcomes'] = { won: 0, out_of_time: 0, bankrupt: 0 }
  let turns = 0
  let winTurns = 0
  let debt = 0
  for (let i = 0; i < games; i++) {
    const o = playGame(`${seedPrefix}-${i}`, policy, config)
    outcomes[o.result] += 1
    turns += o.turns
    debt += bankDebt(o.finalState)
    if (o.result === 'won') winTurns += o.turns
  }
  return {
    games,
    winRate: outcomes.won / games,
    avgTurns: turns / games,
    avgWinTurn: outcomes.won ? winTurns / outcomes.won : null,
    outcomes,
    avgFinalBankDebt: Math.round(debt / games),
  }
}
