/**
 * QA 測試共用工具：引擎轉接、種子隨機、狀態深度檢查。
 *
 * 獨立性原則：
 *  - 只透過引擎「公開入口」（src/engine/index.ts）取用 createGame / dispatch(或 step) / selectors。
 *  - 不匯入引擎內部檔案，不複製引擎邏輯；期望值一律來自 oracle.ts（依規格手寫）。
 *  - 狀態欄位名稱依引擎 README / types.ts 的公開契約（GameState 可 JSON 序列化，見 ARCHITECTURE.md）。
 *
 * 引擎已合併（PR #5、#6）：找不到公開 API 時直接丟錯，不再略過測試。
 */
import { CARDS, assetLoanPrincipal, type CardSpec, type Cycle } from './oracle.ts'

// ---------------------------------------------------------------------------
// 契約型別（QA 自己宣告的最小子集，非引擎型別）
// ---------------------------------------------------------------------------

export interface QaAction {
  type: string
  turn: number
  requestId?: string
  [key: string]: unknown
}

export interface QaLoan {
  id: string
  kind: 'asset' | 'personal' | 'emergency'
  principal: number
  rateBp: number
  assetUid: string | null
}

export interface QaAsset {
  uid: string
  cardId: string
  boughtTurn: number
  purchasePrice: number
  loanId: string | null
}

export interface QaSettlement {
  turn: number
  salary: number
  passive: number
  baselinePassive: number
  base: number
  mult: number
  expenses: number
  interest: number
  totalExpense: number
  eventCash: number
  payout: number
  cashBefore: number
  emergencyLoan: number
  cashAfter: number
  winConditionMet: boolean
}

export interface QaState {
  turn: number
  maxTurns: number
  phase: string
  status: { kind: 'playing' | 'won' | 'lost'; reason?: string; turn?: number }
  seed: string
  profession: { id: string; digitalCashflowPct: number }
  salary: number
  expenseItems: { id: string; amount: number }[]
  expenseDelta: number
  expenseFloor: number
  cash: number
  loans: QaLoan[]
  board: QaAsset[]
  boardSlots: number
  market: {
    offers: (string | null)[]
    rerollsThisTurn: number
    piles: [string[], string[], string[]]
    discard: { cardId: string; turn: number }[]
  }
  cycle: { current: Cycle; next: Cycle; monthsInState: number }
  event: { eventId: string; optionId: string | null; resolved: boolean; cash: number } | null
  pendingPayouts: { dueTurn: number; payouts: number[] }[]
  winStreak: number
  lastSettledTurn: number
  lastSettledPassive: number
  lastSettlement: QaSettlement | null
  log: QaSettlement[]
  processedRequestIds: string[]
}

export interface QaResult {
  state: QaState
  error?: { code: string; message: string }
}

export interface QaEngine {
  createGame(seed: number | string, options?: { professionId?: string }): QaState
  dispatch(state: QaState, action: QaAction, config?: unknown): QaResult
  eventOptionIds(state: QaState): string[]
  mod: Record<string, unknown>
}

// ---------------------------------------------------------------------------
// 載入引擎公開入口
// ---------------------------------------------------------------------------

export async function loadEngine(): Promise<QaEngine> {
  // 唯一入口：src/engine/index.ts（引擎 README「Import everything from src/engine/index.ts」）。
  const mod = (await import('../../src/engine/index.ts')) as unknown as Record<string, unknown>
  const create = mod.createGame as QaEngine['createGame'] | undefined
  const dispatchFn = mod.dispatch as ((s: QaState, a: QaAction, config?: unknown) => QaResult) | undefined
  if (typeof create !== 'function' || typeof dispatchFn !== 'function') {
    throw new Error('引擎公開入口缺少 createGame / dispatch（見 src/engine/README.md）')
  }
  const availableActions = mod.availableActions as
    | ((s: QaState) => { eventOptions: { id: string; enabled: boolean }[] })
    | undefined
  if (typeof availableActions !== 'function') throw new Error('引擎公開入口缺少 availableActions selector')
  return {
    createGame: create,
    dispatch: (s, a, config) => (config === undefined ? dispatchFn(s, a) : dispatchFn(s, a, config)),
    eventOptionIds: (s) => availableActions(s).eventOptions.filter((o) => o.enabled).map((o) => o.id),
    mod,
  }
}

// ---------------------------------------------------------------------------
// 種子隨機（mulberry32）— 與引擎的 RNG 無關，專供 QA 的隨機動作產生器
// ---------------------------------------------------------------------------

export function makeRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const rint = (rnd: () => number, n: number): number => Math.floor(rnd() * n)
export const pick = <T>(rnd: () => number, xs: readonly T[]): T => xs[rint(rnd, xs.length)]

// ---------------------------------------------------------------------------
// 狀態工具
// ---------------------------------------------------------------------------

export function clone<T>(x: T): T {
  return structuredClone(x)
}

export function deepFreeze<T>(x: T): T {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) {
    Object.freeze(x)
    for (const v of Object.values(x as Record<string, unknown>)) deepFreeze(v)
  }
  return x
}

/** 回傳狀態中所有「不是安全整數」的數值（路徑 + 值）。整個狀態不應有任何小數／NaN／Infinity。 */
export function nonIntegerNumbers(x: unknown, path = 'state'): string[] {
  const out: string[] = []
  if (typeof x === 'number') {
    if (!Number.isSafeInteger(x)) out.push(`${path}=${String(x)}`)
  } else if (Array.isArray(x)) {
    x.forEach((v, i) => out.push(...nonIntegerNumbers(v, `${path}[${i}]`)))
  } else if (x && typeof x === 'object') {
    for (const [k, v] of Object.entries(x)) out.push(...nonIntegerNumbers(v, `${path}.${k}`))
  }
  return out
}

export const cardOf = (cardId: string): CardSpec => {
  const spec = CARDS[cardId]
  if (!spec) throw new Error(`QA oracle 沒有卡片 ${cardId}（引擎新增了卡片？請更新 oracle 與 BALANCE.md）`)
  return spec
}

export const totalDebt = (s: QaState): number => s.loans.reduce((a, l) => a + l.principal, 0)

/** 以 oracle 的操作型淨值定義（現金 + Σ 賣出價 − 負債）從狀態算淨值。 */
export function oracleNetWorthOf(s: QaState, nw: (a: { cash: number; board: CardSpec[]; cycle: Cycle; totalDebt: number }) => number): number {
  return nw({ cash: s.cash, board: s.board.map((a) => cardOf(a.cardId)), cycle: s.cycle.current, totalDebt: totalDebt(s) })
}

// ---------------------------------------------------------------------------
// 隨機動作產生器（含刻意非法的動作）
// ---------------------------------------------------------------------------

export type Actor = 'random' | 'endTurnOnly'

/**
 * 產生一個「非 END_TURN」的動作。包含合法與刻意非法／邊界的輸入。
 * phase 'event' 時一定回傳 RESOLVE_EVENT，否則遊戲會卡在選擇事件。
 */
export function randomNonEndAction(s: QaState, rnd: () => number, E: QaEngine): QaAction {
  const turn = rnd() < 0.03 ? s.turn + 1 : s.turn // 少量過期回合動作（應被拒）
  if (s.phase === 'event') {
    const ids = E.eventOptionIds(s)
    const optionId = rnd() < 0.1 ? 'NOPE' : pick(rnd, ids.length ? ids : ['A', 'B'])
    return { type: 'RESOLVE_EVENT', turn, optionId }
  }
  const r = rnd()
  if (r < 0.28) return { type: 'BUY_OFFER', turn, offerIndex: pick(rnd, [0, 0, 1, 1, 2, 2, 3, -1, 1.5]) }
  if (r < 0.46) {
    const uid = s.board.length && rnd() < 0.85 ? pick(rnd, s.board).uid : 'bogus'
    return { type: 'SELL_ASSET', turn, uid }
  }
  if (r < 0.54) {
    const uid = s.board.length ? pick(rnd, s.board).uid : 'bogus'
    return { type: 'MOVE_ASSET', turn, uid, toIndex: pick(rnd, [0, 1, 2, 3, 4, 5, -1]) }
  }
  if (r < 0.66) return { type: 'TAKE_LOAN', turn, amount: pick(rnd, [1000, 1000, 2000, 3000, 500, 0, -1000, 12000, 1000.5]) }
  if (r < 0.78) {
    const loan = s.loans.length ? pick(rnd, s.loans) : undefined
    const amount = loan ? pick(rnd, [1000, loan.principal, 500, 0, loan.principal + 1000]) : 1000
    return { type: 'REPAY_LOAN', turn, loanId: loan ? loan.id : 'bogus', amount }
  }
  if (r < 0.92) return { type: 'REROLL_MARKET', turn }
  if (r < 0.96) return { type: 'END_TURN_TYPO', turn } as QaAction
  return { type: 'BUY_OFFER', turn, offerIndex: 0 }
}

/** 解決事件所需動作（只在 phase 'event'）；policy 決定選第一個或最後一個選項。 */
export function resolveEventAction(s: QaState, E: QaEngine, policy: 'first' | 'last' | 'random', rnd?: () => number): QaAction {
  const ids = E.eventOptionIds(s)
  const optionId = policy === 'first' ? ids[0] : policy === 'last' ? ids[ids.length - 1] : pick(rnd ?? Math.random, ids)
  return { type: 'RESOLVE_EVENT', turn: s.turn, optionId }
}

/** 套用一個動作並要求合法（或回報被拒原因）。 */
export function must(E: QaEngine, s: QaState, a: QaAction): QaState {
  const r = E.dispatch(s, a)
  if (r.error) throw new Error(`dispatch ${a.type} 被拒：${r.error.code} ${r.error.message}`)
  return r.state
}

/**
 * 玩一局（或到指定回合）。每月先做 `actionsPerMonth` 個隨機動作（含非法），再 END_TURN。
 * 回傳每次 END_TURN 前後的快照，供結算對帳。
 */
export interface Played {
  final: QaState
  settlements: { pre: QaState; post: QaState }[]
}

export function playRandomGame(
  E: QaEngine,
  seed: number,
  opts: { professionId?: string; maxActionsPerMonth?: number; stopAtTurn?: number; eventPolicy?: 'first' | 'last' | 'random' } = {},
): Played {
  const rnd = makeRng(seed * 7919 + 17)
  const profs = ['nurse', 'rider', 'engineer']
  let s = E.createGame(seed, { professionId: opts.professionId ?? profs[seed % 3] })
  const settlements: Played['settlements'] = []
  let guard = 0
  while (s.status.kind === 'playing' && guard++ < 5000) {
    if (opts.stopAtTurn !== undefined && s.turn >= opts.stopAtTurn && s.phase === 'action') break
    if (s.phase === 'event') {
      s = must(E, s, resolveEventAction(s, E, opts.eventPolicy ?? 'random', rnd))
      continue
    }
    const k = rint(rnd, (opts.maxActionsPerMonth ?? 4) + 1)
    for (let i = 0; i < k && s.phase === 'action'; i++) s = E.dispatch(s, randomNonEndAction(s, rnd, E)).state
    const pre = s
    const r = E.dispatch(s, { type: 'END_TURN', turn: s.turn })
    if (r.error) throw new Error(`END_TURN 被拒：${r.error.code} ${r.error.message}`)
    s = r.state
    settlements.push({ pre, post: s })
  }
  if (guard >= 5000) throw new Error('playRandomGame 疑似無窮迴圈（遊戲沒有結束）')
  return { final: s, settlements }
}

// ---------------------------------------------------------------------------
// 以公開狀態（可 JSON 序列化）構造測試情境
// ---------------------------------------------------------------------------


/** 複製狀態並套用修改；固定成「月內行動階段、無事件」，方便隔離單一規則。 */
export function craft(base: QaState, patch: (s: QaState) => void = () => {}): QaState {
  const s = clone(base)
  s.phase = 'action'
  s.event = null
  s.pendingPayouts = []
  patch(s)
  return s
}

let uidCounter = 0

/** 在資產板最右邊加一張資產；withLoan=true 時以平穩景氣的資產貸款本金建立綁定貸款。 */
export function addAsset(s: QaState, cardId: string, opts: { boughtTurn?: number; withLoan?: boolean } = {}): QaAsset {
  const spec = cardOf(cardId)
  const uid = `QA-A${++uidCounter}`
  let loanId: string | null = null
  if (opts.withLoan) {
    const principal = assetLoanPrincipal(spec, 'stable')
    if (principal > 0) {
      loanId = `QA-L${uidCounter}`
      s.loans.push({ id: loanId, kind: 'asset', principal, rateBp: 50, assetUid: uid })
    }
  }
  const a: QaAsset = { uid, cardId, boughtTurn: opts.boughtTurn ?? 1, purchasePrice: spec.price, loanId }
  s.board.push(a)
  return a
}

export function addPersonalLoan(s: QaState, principal: number, rateBp = 150, kind: 'personal' | 'emergency' = 'personal'): QaLoan {
  const l: QaLoan = { id: `QA-P${++uidCounter}`, kind, principal, rateBp, assetUid: null }
  s.loans.push(l)
  return l
}

/** 一個「第 turn 月、尚未結算本月」的乾淨護理師／外送員／工程師狀態。 */
export function midGameBase(E: QaEngine, professionId: string, turn = 10): QaState {
  return craft(E.createGame(`qa-base-${professionId}`, { professionId }), (s) => {
    s.turn = turn
    s.lastSettledTurn = turn - 1
    s.cycle = { current: 'stable', next: 'stable', monthsInState: 3 }
    s.winStreak = 0
    s.lastSettledPassive = 0
    s.market.offers = ['F2', 'B5', 'M1']
    s.market.rerollsThisTurn = 0
    s.processedRequestIds = []
  })
}
