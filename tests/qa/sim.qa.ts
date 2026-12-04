/**
 * QA 獨立模擬器：自己的策略、自己的對局迴圈，只用引擎公開 API（createGame / dispatch / availableActions）。
 * 不使用 src/engine/sim.ts，不複製引擎規則；評估函式用 oracle.ts（依規格手寫）。
 *
 * 策略定義依 docs/BALANCE.md §6（第 110–114 行）：
 *  - endTurnOnly：從不行動（選擇事件時拒絕 / 或選第一項，兩種都跑）。
 *  - randomBal6：每月 50% 機率從市場隨機挑一張買得起的買入，滿格時隨機賣一張；不借信貸。
 *  - randomLegal：每月 0–3 個完全隨機的動作（含借還款、重抽、排序），只留下引擎接受的。
 *  - reasonable：每月最多 3 次，挑「買入後（基準被動收入 + 節流）增量 − 新增利息」最大且 > 0 的卡；
 *               滿格時以同一目標函數評估「賣一張再買」；不借信貸、不重抽。
 *  - arbitrage：衰退時槓桿買入（借信貸補頭期）、繁榮時賣出獲利資產並還款；平穩時照 reasonable。
 *  - reckless：（破產探針）每月借滿信貸、買光買得起的卡、重抽燒現金，事件一律選最後一項。
 */
import {
  CARDS,
  PROFESSIONS,
  assetLoanPrincipal,
  baselinePassive,
  ceilDiv,
  creditLimit,
  downPayment,
  rerollCost,
  saleProceeds,
  sumOf,
  totalInterest,
  type CardSpec,
} from './oracle.ts'
import { cardOf, loadEngine, makeRng, pick, randomNonEndAction, rint, totalDebt, type QaAction, type QaEngine, type QaState } from './qa-harness.ts'

export type StrategyName = 'endTurnOnly' | 'endTurnOnlyFirst' | 'randomBal6' | 'randomLegal' | 'reasonable' | 'arbitrage' | 'reckless'
export type Career = 'nurse' | 'rider' | 'engineer'
export const CAREERS: Career[] = ['nurse', 'rider', 'engineer']
export const STRATEGIES: StrategyName[] = ['endTurnOnly', 'endTurnOnlyFirst', 'randomBal6', 'randomLegal', 'reasonable', 'arbitrage', 'reckless']

type Rnd = () => number
interface Ctx {
  E: QaEngine
  rnd: Rnd
}

const act = (c: Ctx, s: QaState, a: QaAction): { s: QaState; ok: boolean } => {
  const r = c.E.dispatch(s, a)
  return { s: r.state, ok: !r.error }
}

const specsOf = (s: QaState): CardSpec[] => s.board.map((a) => cardOf(a.cardId))
const reductionsOf = (b: readonly CardSpec[]): number => sumOf(b.map((x) => x.expenseReduction ?? 0))

/** 目標函數：基準被動收入 + 節流 − 利息（與總支出缺口同方向）。 */
function objective(s: QaState, board: readonly CardSpec[], loans: readonly { principal: number; rateBp: number }[]): number {
  return baselinePassive(board, { digitalPct: s.profession.digitalCashflowPct }) + reductionsOf(board) - totalInterest(loans)
}

interface BuyPlan {
  offerIndex: number
  sellUid?: string
  score: number
}

/** 評估所有「買（必要時先賣一張）」方案，回傳增量最大且 > 0 的一個。 */
function bestBuyPlan(s: QaState): BuyPlan | null {
  const cyc = s.cycle.current
  const limit = creditLimit(s.salary, s.lastSettledPassive)
  const board = specsOf(s)
  const baseScore = objective(s, board, s.loans)
  let best: BuyPlan | null = null
  s.market.offers.forEach((id, offerIndex) => {
    if (!id) return
    const card = cardOf(id)
    if (card.unique && board.some((b) => b.id === card.id)) return
    const down = downPayment(card, cyc)
    const loan = assetLoanPrincipal(card, cyc)
    const newLoan = loan > 0 ? [{ principal: loan, rateBp: 50 }] : []
    if (s.board.length < s.boardSlots) {
      if (s.cash < down || totalDebt(s) + loan > limit) return
      const score = objective(s, [...board, card], [...s.loans, ...newLoan]) - baseScore
      if (score > 0 && (!best || score > best.score)) best = { offerIndex, score }
      return
    }
    // 板子滿：試每一張可賣的資產
    for (const asset of s.board) {
      if (asset.boughtTurn >= s.turn) continue
      const own = cardOf(asset.cardId)
      const ownLoan = s.loans.find((l) => l.id === asset.loanId)?.principal ?? 0
      const proceeds = saleProceeds(own, cyc, ownLoan)
      if (s.cash + proceeds < 0) continue
      const cash2 = s.cash + proceeds
      const debt2 = totalDebt(s) - ownLoan
      if (cash2 < down || debt2 + loan > limit) continue
      const board2 = board.filter((_, i) => s.board[i].uid !== asset.uid)
      const loans2 = s.loans.filter((l) => l.id !== asset.loanId)
      const score = objective(s, [...board2, card], [...loans2, ...newLoan]) - baseScore
      if (score > 0 && (!best || score > best.score)) best = { offerIndex, sellUid: asset.uid, score }
    }
  })
  return best
}

function reasonableMonth(c: Ctx, s0: QaState): QaState {
  let s = s0
  for (let i = 0; i < 3; i++) {
    const plan = bestBuyPlan(s)
    if (!plan) break
    if (plan.sellUid) {
      const r = act(c, s, { type: 'SELL_ASSET', turn: s.turn, uid: plan.sellUid })
      if (!r.ok) break
      s = r.s
    }
    const r = act(c, s, { type: 'BUY_OFFER', turn: s.turn, offerIndex: plan.offerIndex })
    if (!r.ok) break
    s = r.s
  }
  return s
}

/** BALANCE §4 事件的決策（以事件 id 與可選項）。 */
function eventAction(c: Ctx, s: QaState, policy: 'reasonable' | 'random' | 'first' | 'last'): QaAction {
  const ids = c.E.eventOptionIds(s)
  const evId = s.event?.eventId
  let optionId = ids[0]
  if (policy === 'last') optionId = ids[ids.length - 1]
  else if (policy === 'random') optionId = pick(c.rnd, ids)
  else if (policy === 'reasonable') {
    if (evId === 'E09') optionId = 150 * (s.maxTurns - s.turn + 1) < 1200 && ids.includes('A') ? 'A' : ids.includes('B') ? 'B' : ids[0]
    else if (evId === 'E10') optionId = s.cash >= 3000 && ids.includes('A') ? 'A' : (ids.find((x) => x === 'B') ?? ids[0])
    else if (evId === 'E11') optionId = ids.includes('A') ? 'A' : ids[0]
  }
  return { type: 'RESOLVE_EVENT', turn: s.turn, optionId }
}

function randomBal6Month(c: Ctx, s0: QaState): QaState {
  let s = s0
  if (c.rnd() >= 0.5) return s
  const cyc = s.cycle.current
  const limit = creditLimit(s.salary, s.lastSettledPassive)
  const legal = (st: QaState): number[] =>
    st.market.offers.flatMap((id, i) => {
      if (!id) return []
      const card = cardOf(id)
      if (card.unique && st.board.some((a) => a.cardId === id)) return []
      return st.cash >= downPayment(card, cyc) && totalDebt(st) + assetLoanPrincipal(card, cyc) <= limit ? [i] : []
    })
  if (s.board.length >= s.boardSlots) {
    const sellable = s.board.filter((a) => a.boughtTurn < s.turn)
    if (!sellable.length) return s
    const r = act(c, s, { type: 'SELL_ASSET', turn: s.turn, uid: pick(c.rnd, sellable).uid })
    if (r.ok) s = r.s
    else return s
  }
  const options = legal(s)
  if (!options.length || s.board.length >= s.boardSlots) return s
  return act(c, s, { type: 'BUY_OFFER', turn: s.turn, offerIndex: pick(c.rnd, options) }).s
}

function randomLegalMonth(c: Ctx, s0: QaState): QaState {
  let s = s0
  const k = rint(c.rnd, 4)
  for (let i = 0; i < k; i++) {
    for (let tries = 0; tries < 6; tries++) {
      const r = c.E.dispatch(s, randomNonEndAction(s, c.rnd, c.E))
      if (!r.error) {
        s = r.state
        break
      }
    }
  }
  return s
}

function repayLoans(c: Ctx, s0: QaState, reserve: number): QaState {
  let s = s0
  for (const l of s0.loans.filter((x) => x.kind !== 'asset')) {
    const cur = s.loans.find((x) => x.id === l.id)
    if (!cur) continue
    const amount = s.cash - reserve >= cur.principal ? cur.principal : Math.floor(Math.min(cur.principal, s.cash - reserve) / 1000) * 1000
    if (amount <= 0) continue
    const r = act(c, s, { type: 'REPAY_LOAN', turn: s.turn, loanId: cur.id, amount })
    if (r.ok) s = r.s
  }
  return s
}

function arbitrageMonth(c: Ctx, s0: QaState): QaState {
  let s = s0
  const cyc = s.cycle.current
  if (cyc === 'boom') {
    for (const a of [...s.board]) {
      if (a.boughtTurn >= s.turn) continue
      const spec = cardOf(a.cardId)
      const loan = s.loans.find((l) => l.id === a.loanId)?.principal ?? 0
      const gross = saleProceeds(spec, cyc, 0)
      if (gross > a.purchasePrice && s.cash + gross - loan >= 0) {
        const r = act(c, s, { type: 'SELL_ASSET', turn: s.turn, uid: a.uid })
        if (r.ok) s = r.s
      }
    }
    return repayLoans(c, s, 1000)
  }
  if (cyc === 'recession') {
    for (let i = 0; i < 5; i++) {
      if (s.board.length >= s.boardSlots) break
      const limit = creditLimit(s.salary, s.lastSettledPassive)
      let best: { idx: number; price: number; personal: number } | null = null
      s.market.offers.forEach((id, idx) => {
        if (!id) return
        const card = cardOf(id)
        if (card.unique && s.board.some((b) => b.cardId === id)) return
        const down = downPayment(card, cyc)
        const loan = assetLoanPrincipal(card, cyc)
        const personal = s.cash >= down ? 0 : ceilDiv(down - s.cash, 1000) * 1000
        if (totalDebt(s) + loan + personal > limit) return
        if (!best || card.price > best.price) best = { idx, price: card.price, personal }
      })
      if (!best) break
      const b = best as { idx: number; personal: number }
      if (b.personal > 0) {
        const r = act(c, s, { type: 'TAKE_LOAN', turn: s.turn, amount: b.personal })
        if (!r.ok) break
        s = r.s
      }
      const r = act(c, s, { type: 'BUY_OFFER', turn: s.turn, offerIndex: b.idx })
      if (!r.ok) break
      s = r.s
    }
    return s
  }
  s = reasonableMonth(c, s)
  return repayLoans(c, s, 2000)
}

function recklessMonth(c: Ctx, s0: QaState): QaState {
  let s = s0
  const limit = creditLimit(s.salary, s.lastSettledPassive)
  const room = Math.floor(Math.max(0, limit - totalDebt(s)) / 1000) * 1000
  if (room > 0) {
    const r = act(c, s, { type: 'TAKE_LOAN', turn: s.turn, amount: room })
    if (r.ok) s = r.s
  }
  for (let round = 0; round < 12; round++) {
    let bought = false
    for (let idx = 0; idx < s.market.offers.length; idx++) {
      const r = act(c, s, { type: 'BUY_OFFER', turn: s.turn, offerIndex: idx })
      if (r.ok) {
        s = r.s
        bought = true
      }
    }
    if (!bought) {
      const r = act(c, s, { type: 'REROLL_MARKET', turn: s.turn })
      if (!r.ok) break
      s = r.s
    }
  }
  // 板子滿了還有現金：用重抽燒掉
  for (let i = 0; i < 12; i++) {
    const r = act(c, s, { type: 'REROLL_MARKET', turn: s.turn })
    if (!r.ok) break
    s = r.s
  }
  return s
}

export interface GameResult {
  won: boolean
  reason: 'won' | 'timeout' | 'bankrupt'
  endTurn: number
  maxCash: number
  maxNetWorthProxy: number
  final: QaState
}

export function playOne(E: QaEngine, strategy: StrategyName, career: Career, seed: string): GameResult {
  const rnd = makeRng(Array.from(seed).reduce((a, ch) => (Math.imul(a, 31) + ch.charCodeAt(0)) >>> 0, 7))
  const c: Ctx = { E, rnd }
  let s = E.createGame(seed, { professionId: career })
  let maxCash = s.cash
  let guard = 0
  const eventPolicy: Record<StrategyName, 'reasonable' | 'random' | 'first' | 'last'> = {
    endTurnOnly: 'last',
    endTurnOnlyFirst: 'first',
    randomBal6: 'random',
    randomLegal: 'random',
    reasonable: 'reasonable',
    arbitrage: 'reasonable',
    reckless: 'last',
  }
  while (s.status.kind === 'playing' && guard++ < 400) {
    if (s.phase === 'event') {
      const r = E.dispatch(s, eventAction(c, s, eventPolicy[strategy]))
      if (r.error) throw new Error(`事件動作被拒：${r.error.code} seed=${seed}`)
      s = r.state
      continue
    }
    switch (strategy) {
      case 'reasonable':
        s = reasonableMonth(c, s)
        break
      case 'randomBal6':
        s = randomBal6Month(c, s)
        break
      case 'randomLegal':
        s = randomLegalMonth(c, s)
        break
      case 'arbitrage':
        s = arbitrageMonth(c, s)
        break
      case 'reckless':
        s = recklessMonth(c, s)
        break
      default:
        break
    }
    const r = E.dispatch(s, { type: 'END_TURN', turn: s.turn })
    if (r.error) throw new Error(`END_TURN 被拒：${r.error.code} seed=${seed}`)
    s = r.state
    maxCash = Math.max(maxCash, s.cash)
  }
  if (guard >= 400) throw new Error(`模擬沒有結束 seed=${seed}`)
  const st = s.status
  return {
    won: st.kind === 'won',
    reason: st.kind === 'won' ? 'won' : (st as { reason: 'timeout' | 'bankrupt' }).reason,
    endTurn: (st as { turn: number }).turn,
    maxCash,
    maxNetWorthProxy: 0,
    final: s,
  }
}

export interface SimRow {
  strategy: StrategyName
  career: Career
  games: number
  wins: number
  winRate: number
  timeouts: number
  bankrupts: number
  avgWinTurn: number | null
  medianWinTurn: number | null
  avgEndTurn: number
  maxCash: number
  maxCashSeed: string
}

export function runCell(E: QaEngine, strategy: StrategyName, career: Career, games: number): SimRow {
  let wins = 0
  let timeouts = 0
  let bankrupts = 0
  let maxCash = -Infinity
  let maxCashSeed = ''
  const winTurns: number[] = []
  let endSum = 0
  for (let i = 0; i < games; i++) {
    const seed = `qa-sim-${career}-${i}`
    const g = playOne(E, strategy, career, seed)
    if (g.won) {
      wins++
      winTurns.push(g.endTurn)
    } else if (g.reason === 'timeout') timeouts++
    else bankrupts++
    endSum += g.endTurn
    if (g.maxCash > maxCash) {
      maxCash = g.maxCash
      maxCashSeed = seed
    }
  }
  winTurns.sort((a, b) => a - b)
  const median = winTurns.length ? (winTurns[Math.floor((winTurns.length - 1) / 2)] + winTurns[Math.floor(winTurns.length / 2)]) / 2 : null
  return {
    strategy,
    career,
    games,
    wins,
    winRate: wins / games,
    timeouts,
    bankrupts,
    avgWinTurn: winTurns.length ? sumOf(winTurns) / winTurns.length : null,
    medianWinTurn: median,
    avgEndTurn: endSum / games,
    maxCash,
    maxCashSeed,
  }
}

export async function runSim(games: number, strategies: StrategyName[] = STRATEGIES): Promise<SimRow[]> {
  const E = await loadEngine()
  const rows: SimRow[] = []
  for (const strategy of strategies) for (const career of CAREERS) rows.push(runCell(E, strategy, career, games))
  return rows
}

export function formatTable(rows: SimRow[]): string {
  const pct = (x: number): string => `${(x * 100).toFixed(1)}%`
  const out = ['| 策略 | 職業 | 局數 | 勝率 | 勝 | timeout | bankrupt | 勝利月份（平均 / 中位） | 平均結束月 | 最高現金 |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |']
  for (const r of rows) {
    out.push(
      `| ${r.strategy} | ${r.career} | ${r.games} | ${pct(r.winRate)} | ${r.wins} | ${r.timeouts} | ${r.bankrupts} | ${r.avgWinTurn === null ? '—' : `${r.avgWinTurn.toFixed(1)} / ${r.medianWinTurn}`} | ${r.avgEndTurn.toFixed(1)} | ${r.maxCash.toLocaleString('en-US')} |`,
    )
  }
  const byStrategy = new Map<StrategyName, SimRow[]>()
  for (const r of rows) byStrategy.set(r.strategy, [...(byStrategy.get(r.strategy) ?? []), r])
  out.push('', '三職業平均勝率：')
  for (const [k, v] of byStrategy) out.push(`- ${k}: ${pct(v.reduce((a, r) => a + r.winRate, 0) / v.length)}（bankrupt 合計 ${sumOf(v.map((r) => r.bankrupts))}）`)
  return out.join('\n')
}

// 讓 PROFESSIONS / CARDS 的匯入不被視為未使用（供報告腳本取用）
export const _refs = { PROFESSIONS, CARDS, rerollCost }
