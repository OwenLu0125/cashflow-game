/**
 * Headless simulation (no UI). Policies follow docs/BALANCE.md §6 plus an
 * arbitrage + max-leverage stress policy. Policies only read selectors and
 * send actions; the engine enforces every rule. Fully seeded and reproducible.
 */
import { DEFAULT_CONFIG } from './config/index.ts'
import { dispatch, newGame } from './engine.ts'
import { nextInt, seedToRngState } from './rng.ts'
import {
  availableActions, cardDef, maxBorrow, netWorth, passiveIncome, saleProceeds, salePrice, totalExpense,
} from './selectors.ts'
import type { GameAction, GameConfig, GameState, LoseReason } from './types.ts'

export type PolicyName = 'reasonable' | 'random' | 'endTurnOnly' | 'arbitrage'

interface Ctx { config: GameConfig; rng: number }
type Policy = (s: GameState, ctx: Ctx) => GameAction[]

const remove = (s: GameState, uid: string): GameState => {
  const a = s.board.find((x) => x.uid === uid)!
  return { ...s, board: s.board.filter((x) => x.uid !== uid), loans: s.loans.filter((l) => l.id !== a.loanId) }
}
/** Net monthly value of an asset: (passive − totalExpense) with it minus without it. */
function contribution(s: GameState, uid: string, c: GameConfig): number {
  const w = remove(s, uid)
  return (passiveIncome(s, c) - totalExpense(s, c)) - (passiveIncome(w, c) - totalExpense(w, c))
}

function rand(ctx: Ctx, n: number): number {
  let v: number
  ;[v, ctx.rng] = nextInt(ctx.rng, n)
  return v
}

/** Pick an event option: decline if possible (passive player). */
function passiveEventChoice(s: GameState): string {
  const opts = availableActions(s).eventOptions.filter((o) => o.enabled)
  return (opts.find((o) => o.id === 'B' && s.event?.eventId !== 'E09') ?? opts[0]).id
}

function sensibleEventChoice(s: GameState): string {
  const opts = availableActions(s).eventOptions.filter((o) => o.enabled)
  const remaining = s.maxTurns - s.turn + 1
  const id = s.event?.eventId
  let pick = opts[0].id
  if (id === 'E09') pick = 150 * remaining > 1200 ? 'B' : 'A'
  if (id === 'E10') pick = s.cash >= 3000 ? 'A' : 'B' // EV +375, keep a buffer
  if (id === 'E11') pick = 'A'
  return opts.find((o) => o.id === pick)?.id ?? opts[0].id
}

const endTurnOnly: Policy = () => []

const random: Policy = (s, ctx) => {
  if (rand(ctx, 2) === 0) return []
  const av = availableActions(s, ctx.config)
  const acts: GameAction[] = []
  if (s.board.length >= s.boardSlots) {
    const sellable = av.sellable.filter((x) => x.enabled)
    if (!sellable.length) return []
    acts.push({ type: 'SELL_ASSET', turn: s.turn, uid: sellable[rand(ctx, sellable.length)].uid })
    return acts // buy decided on the next policy call this month
  }
  const buyable = av.offers.filter((o) => o.enabled)
  if (buyable.length) acts.push({ type: 'BUY_OFFER', turn: s.turn, offerIndex: buyable[rand(ctx, buyable.length)].offerIndex })
  return acts
}

/** BALANCE §6 "合理玩法": ≤ 3 buys/month, best (Δpassive − ΔtotalExpense) > 0, replace weakest when full; no loans, no reroll. */
function bestBuy(s: GameState, c: GameConfig, ignoreFull: boolean) {
  return availableActions(s, c).offers
    .filter((o) => o.enabled || (ignoreFull && o.disabledReason === 'board_full' && s.cash >= o.downPayment))
    .map((o) => ({ o, gain: o.passiveAfter - o.passiveBefore - (o.totalExpenseAfter - o.totalExpenseBefore) }))
    .filter((x) => x.gain > 0)
    .sort((a, b) => b.gain - a.gain)[0]
}

const reasonable: Policy = (s, ctx) => {
  const c = ctx.config
  if (s.board.length < s.boardSlots) {
    const b = bestBuy(s, c, false)
    return b ? [{ type: 'BUY_OFFER', turn: s.turn, offerIndex: b.o.offerIndex }] : []
  }
  const b = bestBuy(s, c, true)
  if (!b) return []
  const weakest = availableActions(s, c).sellable
    .filter((x) => x.enabled)
    .map((x) => ({ x, contrib: contribution(s, x.uid, c) }))
    .sort((p, q) => p.contrib - q.contrib)[0]
  if (!weakest || b.gain <= weakest.contrib) return []
  return [{ type: 'SELL_ASSET', turn: s.turn, uid: weakest.x.uid }]
}

/**
 * Stress policy: in recession buy the most expensive affordable card with the
 * lowest down payment, borrowing personal loans up to the credit limit; in boom
 * sell everything bought cheaper than it now sells for; otherwise `reasonable`.
 */
const arbitrage: Policy = (s, ctx) => {
  const c = ctx.config
  const av = availableActions(s, c)
  if (s.cycle.current === 'boom') {
    const sell = av.sellable.find((x) => {
      const a = s.board.find((b) => b.uid === x.uid)!
      return x.enabled && salePrice(s, a, c) > a.purchasePrice && saleProceeds(s, a, c) > 0
    })
    if (sell) return [{ type: 'SELL_ASSET', turn: s.turn, uid: sell.uid }]
  }
  if (s.cycle.current === 'recession' && s.board.length < s.boardSlots) {
    const target = av.offers
      .filter((o) => o.cardId && (o.enabled || o.disabledReason === 'insufficient_cash') && !cardDef(o.cardId, c).ignoresCycle)
      .sort((a, b) => cardDef(a.cardId, c).downPaymentPct - cardDef(b.cardId, c).downPaymentPct || b.purchasePrice - a.purchasePrice)[0]
    if (target) {
      if (target.enabled) return [{ type: 'BUY_OFFER', turn: s.turn, offerIndex: target.offerIndex }]
      const gap = Math.ceil((target.downPayment - s.cash) / c.personalLoan.step) * c.personalLoan.step
      if (gap <= maxBorrow(s, c) - target.loan && gap > 0)
        return [{ type: 'TAKE_LOAN', turn: s.turn, amount: gap }]
    }
  }
  return reasonable(s, ctx)
}

export const POLICIES: Record<PolicyName, Policy> = { reasonable, random, endTurnOnly, arbitrage }

export interface GameOutcome {
  result: 'won' | LoseReason
  turns: number
  maxCash: number
  maxNetWorth: number
  finalNetWorth: number
}

function runGame(seed: string, policyName: PolicyName, professionId: string, config: GameConfig) {
  const policy = POLICIES[policyName]
  const ctx: Ctx = { config, rng: seedToRngState(`policy:${seed}`) }
  let s = newGame(seed, { professionId, config })
  let maxCash = s.cash
  let maxNetWorth = netWorth(s, config)
  const apply = (a: GameAction): boolean => {
    const r = dispatch(s, a, config)
    if (r.error) return false
    s = r.state
    maxCash = Math.max(maxCash, s.cash)
    maxNetWorth = Math.max(maxNetWorth, netWorth(s, config))
    return true
  }
  while (s.status.kind === 'playing') {
    if (s.phase === 'event') {
      const opt = policyName === 'random'
        ? (() => { const o = availableActions(s, config).eventOptions.filter((x) => x.enabled); return o[rand(ctx, o.length)].id })()
        : policyName === 'endTurnOnly' ? passiveEventChoice(s) : sensibleEventChoice(s)
      apply({ type: 'RESOLVE_EVENT', turn: s.turn, optionId: opt })
      continue
    }
    // Up to 6 policy steps per month (3 buys + their replacement sales / loans).
    for (let i = 0; i < 6; i++) {
      const acts = policy(s, ctx)
      if (!acts.length || !acts.every(apply)) break
    }
    if (!apply({ type: 'END_TURN', turn: s.turn })) throw new Error('END_TURN rejected in sim')
  }
  return { state: s, maxCash, maxNetWorth }
}

export function playGameFinal(seed: string, policyName: PolicyName, professionId: string, config: GameConfig = DEFAULT_CONFIG): GameState {
  return runGame(seed, policyName, professionId, config).state
}

export function playGame(seed: string, policyName: PolicyName, professionId: string, config: GameConfig = DEFAULT_CONFIG): GameOutcome {
  const { state: s, maxCash, maxNetWorth } = runGame(seed, policyName, professionId, config)
  return {
    result: s.status.kind === 'won' ? 'won' : s.status.kind === 'lost' ? s.status.reason : 'timeout',
    turns: s.turn,
    maxCash,
    maxNetWorth,
    finalNetWorth: netWorth(s, config),
  }
}

export interface SimReport {
  policy: PolicyName
  professionId: string
  games: number
  wins: number
  winRate: number
  timeout: number
  bankrupt: number
  avgTurns: number
  avgWinTurn: number | null
  maxCash: number
  maxNetWorth: number
  avgFinalNetWorth: number
}

export function simulate(policy: PolicyName, professionId: string, games: number, seedPrefix = 'sim', config: GameConfig = DEFAULT_CONFIG): SimReport {
  let wins = 0, timeout = 0, bankrupt = 0, turns = 0, winTurns = 0, maxCash = 0, maxNW = 0, nw = 0
  for (let i = 0; i < games; i++) {
    const o = playGame(`${seedPrefix}-${i}`, policy, professionId, config)
    if (o.result === 'won') { wins++; winTurns += o.turns } else if (o.result === 'timeout') timeout++; else bankrupt++
    turns += o.turns
    maxCash = Math.max(maxCash, o.maxCash)
    maxNW = Math.max(maxNW, o.maxNetWorth)
    nw += o.finalNetWorth
  }
  return {
    policy, professionId, games, wins, winRate: wins / games, timeout, bankrupt,
    avgTurns: turns / games, avgWinTurn: wins ? winTurns / wins : null,
    maxCash, maxNetWorth: maxNW, avgFinalNetWorth: Math.round(nw / games),
  }
}
