/**
 * ⚠️ TEMPORARY MOCK ENGINE — stand-in for 引擎 Agent's `src/engine` (engine/core-v0).
 *
 * Follows docs/GAME_DESIGN.md §0–§4 and docs/BALANCE.md quick-reference numbers closely
 * enough to play-test the UI. It is NOT the source of truth for rules or balance and will
 * be deleted when the real engine lands. Swap point: `src/ui/game/engine.ts` only.
 *
 * Pure functions, deterministic per seed, never mutates input, JSON-serialisable state.
 */
import type {
  BuyPreview,
  CardDef,
  CardTag,
  Economy,
  EventDef,
  GameAction,
  GameConfig,
  GameState,
  LogEntry,
  Loan,
  Money,
  OwnedAsset,
  Profession,
  SellPreview,
  SettlementBreakdown,
} from '../game/types.ts'

// ───────────────────────── constants (BALANCE §2) ─────────────────────────
export const MAX_TURNS = 24
export const WIN_STREAK = 2
export const BOARD_SLOTS = 5
export const REROLL_STEP = 200
export const LOAN_STEP = 1000
const RATE_BP = { asset: 50, personal: 150, emergency: 300 } as const
const BUY_PCT: Record<Economy, number> = { stable: 100, boom: 110, recession: 85 }
const SELL_PCT: Record<Economy, number> = { stable: 100, boom: 110, recession: 80 }

// ───────────────────────── professions (BALANCE §1) ─────────────────────────
export const PROFESSIONS: Profession[] = [
  {
    id: 'nurse', name: '護理師', salary: 4000, startingCash: 3000, perk: '無特性，最穩的開局', difficulty: '普通',
    expenses: [
      { id: 'rent', label: '房租', amount: 1000 },
      { id: 'living', label: '生活費', amount: 1400 },
      { id: 'scooter', label: '機車貸', amount: 200 },
    ],
  },
  {
    id: 'courier', name: '外送騎士', salary: 2600, startingCash: 1000, perk: '無特性，支出最低', difficulty: '普通',
    expenses: [
      { id: 'rent', label: '房租', amount: 700 },
      { id: 'living', label: '生活費', amount: 1100 },
    ],
  },
  {
    id: 'engineer', name: '工程師', salary: 5600, startingCash: 3000, perk: '「數位」卡現金流 +25%', difficulty: '偏難', digitalBonusPct: 125,
    expenses: [
      { id: 'rent', label: '房租', amount: 1500 },
      { id: 'living', label: '生活費', amount: 1300 },
      { id: 'student', label: '學貸', amount: 600 },
    ],
  },
]

// ───────────────────────── cards (BALANCE §3) ─────────────────────────
export const CARDS: CardDef[] = [
  { id: 'H1', name: '頂樓加蓋套房', tag: 'property', tier: 1, price: 6000, downPct: 20, cashflow: 270, effectText: '' },
  { id: 'H3', name: '停車位', tag: 'property', tier: 1, price: 4000, downPct: 25, cashflow: 170, effectText: '繁榮時現金流 ×1.5', economyCashflowPct: { boom: 150 } },
  { id: 'H2', name: '老公寓兩房', tag: 'property', tier: 2, price: 15000, downPct: 20, cashflow: 700, effectText: '' },
  { id: 'H5', name: '包租聯盟', tag: 'property', tier: 2, price: 12000, downPct: 20, cashflow: 400, effectText: '每張其他房產 +80', synergy: { tag: 'property', amount: 80 } },
  { id: 'H4', name: '學區三房', tag: 'property', tier: 3, price: 32000, downPct: 20, cashflow: 1550, effectText: '' },
  { id: 'M1', name: '指數基金', tag: 'market', tier: 1, price: 3000, downPct: 100, cashflow: 80, effectText: '複利 +0.1', multAdd: 100 },
  { id: 'M2', name: '高股息股', tag: 'market', tier: 1, price: 5000, downPct: 100, cashflow: 330, effectText: '衰退時現金流 ×0.5', economyCashflowPct: { recession: 50 } },
  { id: 'M5', name: '公債', tag: 'market', tier: 1, price: 5000, downPct: 100, cashflow: 250, effectText: '買賣價不受景氣影響', ignoresEconomy: true },
  { id: 'M4', name: '再投資計畫', tag: 'market', tier: 2, price: 8000, downPct: 100, cashflow: 0, effectText: '複利 ×1.2（放越右邊越強）', multMul: 1200 },
  { id: 'B1', name: '夜市雞排攤', tag: 'physical', tier: 1, price: 2500, downPct: 100, cashflow: 200, effectText: '' },
  { id: 'B5', name: '自動販賣機', tag: 'physical', tier: 1, price: 2000, downPct: 100, cashflow: 130, effectText: '每張其他實體 +30', synergy: { tag: 'physical', amount: 30 } },
  { id: 'B2', name: '自助洗衣店', tag: 'physical', tier: 2, price: 9000, downPct: 100, cashflow: 670, effectText: '' },
  { id: 'B3', name: '手搖飲加盟', tag: 'physical', tier: 2, price: 16000, downPct: 50, cashflow: 1280, effectText: '' },
  { id: 'B7', name: '連鎖品牌授權', tag: 'physical', tier: 3, price: 45000, downPct: 30, cashflow: 2290, effectText: '' },
  { id: 'D1', name: '個人部落格', tag: 'digital', tier: 1, price: 1200, downPct: 100, cashflow: 80, effectText: '每張其他數位 +40', synergy: { tag: 'digital', amount: 40 } },
  { id: 'D2', name: '線上課程', tag: 'digital', tier: 1, price: 4000, downPct: 100, cashflow: 290, effectText: '' },
  { id: 'D3', name: 'SaaS 小工具', tag: 'digital', tier: 2, price: 10000, downPct: 100, cashflow: 470, effectText: '' },
  { id: 'F1', name: '二手機車', tag: 'frugal', tier: 1, price: 800, downPct: 100, cashflow: 0, effectText: '支出 −120（限 1 張）', expenseCut: 120, unique: true },
  { id: 'F2', name: '自炊計畫', tag: 'frugal', tier: 1, price: 400, downPct: 100, cashflow: 0, effectText: '支出 −80（限 1 張）', expenseCut: 80, unique: true },
  { id: 'F3', name: '太陽能板', tag: 'frugal', tier: 2, price: 5000, downPct: 100, cashflow: 0, effectText: '支出 −150、複利 +0.05（限 1 張）', expenseCut: 150, multAdd: 50, unique: true },
  // Event-only card (E11)
  { id: 'X1', name: '老家車庫', tag: 'property', tier: 1, price: 2000, downPct: 100, cashflow: 100, effectText: '事件獲得，無貸款' },
]
const MARKET_POOL = CARDS.filter((c) => c.id !== 'X1')
export const cardById = (id: string): CardDef => CARDS.find((c) => c.id === id)!

// ───────────────────────── events (BALANCE §4) ─────────────────────────
export const EVENTS: (EventDef & { weight: number })[] = [
  { id: 'E01', name: '年終獎金', kind: 'luck', weight: 1, text: '結算時現金 + 1 個月薪資' },
  { id: 'E02', name: '加薪', kind: 'luck', weight: 2, text: '月薪 +5%' },
  { id: 'E03', name: '進修補助', kind: 'luck', weight: 2, text: '結算時現金 +500' },
  { id: 'E04', name: '朋友婚禮', kind: 'mishap', weight: 3, text: '結算時現金 −500' },
  { id: 'E05', name: '看牙醫', kind: 'mishap', weight: 3, text: '結算時現金 −600' },
  { id: 'E06', name: '機車被偷', kind: 'mishap', weight: 2, text: '現金 −800；持有二手機車則改為失去該卡' },
  { id: 'E07', name: '屋頂漏水', kind: 'mishap', weight: 2, text: '每張房產卡 −300' },
  { id: 'E08', name: '客訴風波', kind: 'mishap', weight: 2, text: '結算時現金 −400' },
  { id: 'E09', name: '房東漲租', kind: 'choice', weight: 2, text: '房東要漲租。', choices: [{ id: 'A', label: '接受：支出 +150（永久）' }, { id: 'B', label: '搬家：現金 −1,200' }] },
  { id: 'E10', name: '迷因幣熱潮', kind: 'choice', weight: 1, text: '朋友拉你上車。下月結算隨機返還 0／500／2,000／3,000。', choices: [{ id: 'A', label: '投入 1,000' }, { id: 'B', label: '不投' }] },
  { id: 'E11', name: '老家車庫', kind: 'choice', weight: 1, text: '長輩要把老家車庫過戶給你（房產，月 +100，佔 1 格）。', choices: [{ id: 'A', label: '收下（佔 1 格）' }, { id: 'B', label: '婉拒' }] },
  { id: 'E12', name: '稅務提醒', kind: 'mishap', weight: 1, text: '現金 − 被動收入 × 10%' },
]
export const eventById = (id: string) => EVENTS.find((e) => e.id === id)!

// ───────────────────────── rng (mulberry32) ─────────────────────────
function rand(s: number): [number, number] {
  const next = (s + 0x6d2b79f5) | 0
  let t = next
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next]
}
function weighted<T>(items: T[], w: (t: T) => number, s: number): [T, number] {
  const total = items.reduce((a, x) => a + w(x), 0)
  const [r, ns] = rand(s)
  let x = r * total
  for (const it of items) {
    x -= w(it)
    if (x < 0) return [it, ns]
  }
  return [items[items.length - 1], ns]
}

// ───────────────────────── selectors ─────────────────────────
export const selectProfession = (s: GameState): Profession => PROFESSIONS.find((p) => p.id === s.professionId)!
const loanInterest = (l: Loan) => Math.ceil((l.principal * l.rateBp) / 10000)
export const selectInterest = (s: GameState): Money => s.loans.reduce((a, l) => a + loanInterest(l), 0)
export const selectDebt = (s: GameState): Money => s.loans.reduce((a, l) => a + l.principal, 0)
export const selectCreditLimit = (s: GameState): Money => 3 * s.salary + 3 * s.lastPassive
export const selectCreditHeadroom = (s: GameState): Money => Math.max(0, selectCreditLimit(s) - selectDebt(s))
export const selectRerollCost = (s: GameState): Money => REROLL_STEP * (s.market.rerollsThisTurn + 1)

function boardExpenses(s: GameState, board: OwnedAsset[]): Money {
  const lines = s.expenses.reduce((a, e) => a + e.amount, 0)
  const cut = board.reduce((a, b) => a + (cardById(b.cardId).expenseCut ?? 0), 0)
  return Math.max(s.expenseFloor, lines - cut)
}
export const selectExpenses = (s: GameState): Money => boardExpenses(s, s.board)

/** GAME_DESIGN §2 steps 1–3: left → right, +mult and ×mult in board order, floor at the end. */
function computeBoard(s: GameState, board: OwnedAsset[], economy: Economy) {
  const prof = selectProfession(s)
  let base = 0
  let mult = 1000
  const lines = board.map((b) => {
    const c = cardById(b.cardId)
    let cf = c.cashflow
    const ePct = c.economyCashflowPct?.[economy]
    if (ePct) cf = Math.floor((cf * ePct) / 100)
    if (c.synergy) cf += c.synergy.amount * board.filter((o) => o.uid !== b.uid && cardById(o.cardId).tag === c.synergy!.tag).length
    if (c.tag === 'digital' && prof.digitalBonusPct) cf = Math.floor((cf * prof.digitalBonusPct) / 100)
    base += cf
    const multBefore = mult
    if (c.multAdd) mult += c.multAdd
    if (c.multMul) mult = Math.floor((mult * c.multMul) / 1000)
    return { uid: b.uid, cardId: b.cardId, cardCashflow: cf, multBefore, multAfter: mult }
  })
  return { lines, base, mult, passive: Math.floor((base * mult) / 1000) }
}

/** What "end month" would settle right now (also drives the HUD 下月淨 preview). */
export function selectSettlementPreview(s: GameState): SettlementBreakdown {
  const { lines, base, mult, passive } = computeBoard(s, s.board, s.cycle.current)
  const expenses = selectExpenses(s)
  const interest = selectInterest(s)
  const totalExpense = expenses + interest
  const eventCash = (s.event?.cashAtSettlement ?? 0)
  return { lines, base, mult, passive, expenses, interest, totalExpense, salary: s.salary, eventCash, net: s.salary + passive - totalExpense + eventCash }
}
export const selectPassive = (s: GameState) => selectSettlementPreview(s).passive
export const selectTotalExpense = (s: GameState) => selectSettlementPreview(s).totalExpense
/** Passive / total expense in basis points (10000 = 100%). Not capped. */
export function selectEscapeProgressBp(s: GameState): number {
  const p = selectSettlementPreview(s)
  return p.totalExpense <= 0 ? 10000 : Math.floor((p.passive * 10000) / p.totalExpense)
}

function buyCost(s: GameState, c: CardDef) {
  const pct = c.ignoresEconomy ? 100 : BUY_PCT[s.cycle.current]
  const total = Math.ceil((c.price * pct) / 100)
  const down = Math.ceil((c.price * pct * c.downPct) / 10000)
  return { down, loan: total - down }
}

export function selectSellPreview(s: GameState, uid: string): SellPreview {
  const a = s.board.find((b) => b.uid === uid)
  if (!a) return { uid, canSell: false, reason: '沒有這張資產', price: 0, loanPayoff: 0, net: 0 }
  const c = cardById(a.cardId)
  const pct = c.ignoresEconomy ? 100 : SELL_PCT[s.cycle.current]
  const price = Math.floor((c.price * 90 * pct) / 10000)
  const loanPayoff = s.loans.find((l) => l.assetUid === uid)?.principal ?? 0
  const net = price - loanPayoff
  if (s.status.kind !== 'playing') return { uid, canSell: false, reason: '遊戲已結束', price, loanPayoff, net }
  if (s.phase === 'event') return { uid, canSell: false, reason: '先處理本月事件', price, loanPayoff, net }
  if (a.boughtTurn === s.turn) return { uid, canSell: false, reason: '購入當月不可賣', price, loanPayoff, net }
  if (net < 0 && s.cash < -net) return { uid, canSell: false, reason: '現金不足以清償貸款', price, loanPayoff, net }
  return { uid, canSell: true, price, loanPayoff, net }
}

export function selectBuyPreview(s: GameState, index: number, replaceUid?: string): BuyPreview | null {
  const id = s.market.offers[index]
  if (!id) return null
  const c = cardById(id)
  const before = selectSettlementPreview(s)
  const { down, loan } = buyCost(s, c)
  const needsReplace = s.board.length >= s.boardSlots
  let base = s
  let reason: string | undefined
  if (needsReplace && replaceUid) {
    const sp = selectSellPreview(s, replaceUid)
    if (!sp.canSell) reason = sp.reason
    else base = applySell(s, replaceUid)
  }
  const newUid = '__preview__'
  const board = [...(needsReplace && replaceUid ? base.board : s.board), { uid: newUid, cardId: id, boughtTurn: s.turn }]
  const after = computeBoard(base, board, base.cycle.current)
  const newInterest = Math.ceil((loan * RATE_BP.asset) / 10000)
  const totalAfter = boardExpenses(base, board) + selectInterest(base) + newInterest
  if (!reason) {
    if (s.status.kind !== 'playing') reason = '遊戲已結束'
    else if (s.phase === 'event') reason = '先處理本月事件'
    else if (needsReplace && !replaceUid) reason = '資產板已滿，選一張替換'
    else if (c.unique && s.board.some((b) => b.cardId === id && b.uid !== replaceUid)) reason = '同名節流卡限持有 1 張'
    else if (base.cash < down) reason = '現金不足'
    else if (loan > 0 && loan > selectCreditHeadroom(base)) reason = '信用額度不足'
  }
  const pAfter = Math.floor(after.passive)
  return {
    index, card: c, canBuy: !reason, reason, needsReplace, downPayment: down, newLoan: loan, newInterest,
    passiveBefore: before.passive, passiveAfter: pAfter, totalExpenseBefore: before.totalExpense, totalExpenseAfter: totalAfter,
    progressBefore: before.totalExpense ? Math.floor((before.passive * 10000) / before.totalExpense) : 10000,
    progressAfter: totalAfter ? Math.floor((pAfter * 10000) / totalAfter) : 10000,
    effectiveCashflow: after.lines[after.lines.length - 1].cardCashflow,
  }
}

/** Personal / emergency loans can be repaid in 1,000 steps or in full. */
export function selectRepayableLoans(s: GameState): Loan[] {
  return s.loans.filter((l) => l.kind !== 'asset')
}

export function selectCanDispatch(s: GameState, a: GameAction): boolean {
  if (s.status.kind !== 'playing') return false
  if (s.phase === 'event' && a.type !== 'resolveEvent') return false
  switch (a.type) {
    case 'resolveEvent': {
      if (s.phase !== 'event' || !s.event) return false
      if (s.event.eventId === 'E11' && a.choice === 'A' && s.board.length >= s.boardSlots) return false
      if (s.event.eventId === 'E10' && a.choice === 'A' && s.cash < 1000) return false
      return true
    }
    case 'buyOffer':
      return !!selectBuyPreview(s, a.index, a.replaceUid)?.canBuy
    case 'sellAsset':
      return selectSellPreview(s, a.uid).canSell
    case 'moveAsset': {
      const i = s.board.findIndex((b) => b.uid === a.uid)
      return i >= 0 && a.toIndex >= 0 && a.toIndex < s.board.length && a.toIndex !== i
    }
    case 'takeLoan':
      return a.amount > 0 && a.amount % LOAN_STEP === 0 && a.amount <= selectCreditHeadroom(s)
    case 'repayLoan': {
      const l = s.loans.find((x) => x.id === a.loanId)
      if (!l || l.kind === 'asset' || a.amount <= 0 || a.amount > s.cash) return false
      return a.amount === l.principal || (a.amount % LOAN_STEP === 0 && a.amount <= l.principal)
    }
    case 'rerollMarket':
      return s.cash >= selectRerollCost(s)
    case 'endTurn':
      return s.lastSettledTurn < s.turn
  }
}

// ───────────────────────── internals ─────────────────────────
function log(s: GameState, tone: LogEntry['tone'], text: string): GameState {
  return { ...s, nextId: s.nextId + 1, log: [{ id: s.nextId, turn: s.turn, tone, text }, ...s.log].slice(0, 40) }
}
const fmt = (m: Money) => Math.abs(m).toLocaleString('en-US')

function applySell(s: GameState, uid: string): GameState {
  const sp = selectSellPreview(s, uid)
  return {
    ...s,
    cash: s.cash + sp.net,
    board: s.board.filter((b) => b.uid !== uid),
    loans: s.loans.filter((l) => l.assetUid !== uid),
  }
}

function addPersonal(s: GameState, kind: 'personal' | 'emergency', amount: Money): GameState {
  const existing = s.loans.find((l) => l.kind === kind)
  const loans = existing
    ? s.loans.map((l) => (l === existing ? { ...l, principal: l.principal + amount } : l))
    : [...s.loans, { id: kind, kind, principal: amount, rateBp: RATE_BP[kind] }]
  return { ...s, cash: s.cash + amount, loans }
}

function tierWeights(turn: number): [number, number, number] {
  if (turn <= 8) return [70, 30, 0]
  if (turn <= 16) return [35, 50, 15]
  return [15, 50, 35]
}

function drawMarket(s: GameState): GameState {
  if (s.turn === 1) return { ...s, market: { offers: ['F2', 'B5', 'M1'], rerollsThisTurn: s.market.rerollsThisTurn } }
  const w = tierWeights(s.turn)
  let rng = s.rng
  const offers: string[] = []
  while (offers.length < 3) {
    const pool = MARKET_POOL.filter((c) => !offers.includes(c.id))
    const [c, ns] = weighted(pool, (x) => w[x.tier - 1] / MARKET_POOL.filter((y) => y.tier === x.tier).length, rng)
    rng = ns
    offers.push(c.id)
  }
  return { ...s, rng, market: { offers, rerollsThisTurn: s.market.rerollsThisTurn } }
}

function nextEconomy(current: Economy, monthsInState: number, s: number): [Economy, number] {
  const [r, ns] = rand(s)
  if (current === 'stable') return [r < 0.6 ? 'stable' : r < 0.8 ? 'boom' : 'recession', ns]
  if (monthsInState < 2) return [current, ns]
  return [r < 0.5 ? 'stable' : current, ns]
}

function hasTag(s: GameState, tag: CardTag) {
  return s.board.some((b) => cardById(b.cardId).tag === tag)
}

function drawEvent(s: GameState): GameState {
  if (s.turn < 2) return { ...s, event: null, phase: 'action' }
  const ok = EVENTS.filter((e) => {
    if (e.id === 'E07') return hasTag(s, 'property')
    if (e.id === 'E08') return hasTag(s, 'physical')
    if (e.id === 'E10') return s.cash >= 1000
    if (e.id === 'E12') return s.lastPassive >= 2000
    return true
  })
  const [e, rng] = weighted(ok, (x) => x.weight, s.rng)
  let next: GameState = { ...s, rng }
  let cashAtSettlement = 0
  let outcome = e.text
  switch (e.id) {
    case 'E01': cashAtSettlement = s.salary; outcome = `結算時 +${fmt(s.salary)}`; break
    case 'E02': {
      const salary = Math.floor((s.salary * 105) / 100 / 10) * 10
      outcome = `月薪 ${fmt(s.salary)} → ${fmt(salary)}`
      next = { ...next, salary }
      break
    }
    case 'E03': cashAtSettlement = 500; outcome = '結算時 +500'; break
    case 'E04': cashAtSettlement = -500; outcome = '結算時 −500'; break
    case 'E05': cashAtSettlement = -600; outcome = '結算時 −600'; break
    case 'E06': {
      const bike = s.board.find((b) => b.cardId === 'F1')
      if (bike) {
        next = { ...next, board: s.board.filter((b) => b !== bike) }
        outcome = '失去「二手機車」卡'
      } else { cashAtSettlement = -800; outcome = '結算時 −800' }
      break
    }
    case 'E07': {
      const n = s.board.filter((b) => cardById(b.cardId).tag === 'property').length
      cashAtSettlement = -300 * n
      outcome = `${n} 張房產，結算時 −${fmt(300 * n)}`
      break
    }
    case 'E08': cashAtSettlement = -400; outcome = '結算時 −400'; break
    case 'E12': cashAtSettlement = -Math.floor(s.lastPassive / 10); outcome = `結算時 −${fmt(Math.floor(s.lastPassive / 10))}`; break
  }
  const isChoice = e.kind === 'choice'
  next = { ...next, phase: isChoice ? 'event' : 'action', event: { eventId: e.id, choice: null, cashAtSettlement, outcome: isChoice ? '等待你的決定' : outcome } }
  return log(next, e.kind === 'luck' ? 'good' : e.kind === 'mishap' ? 'bad' : 'neutral', `本月事件：${e.name}${isChoice ? '（需抉擇）' : `｜${outcome}`}`)
}

function startMonth(s: GameState): GameState {
  let next = { ...s, market: { offers: s.market.offers, rerollsThisTurn: 0 } }
  if (s.turn > 1) {
    const current = s.cycle.next
    const monthsInState = current === s.cycle.current ? s.cycle.monthsInState + 1 : 1
    const [nextEco, rng] = nextEconomy(current, monthsInState, next.rng)
    next = { ...next, rng, cycle: { current, next: nextEco, monthsInState } }
  }
  next = drawMarket(next)
  return drawEvent(next)
}

// ───────────────────────── public api ─────────────────────────
export function createGame(seed: number, config: GameConfig): GameState {
  const prof = PROFESSIONS.find((p) => p.id === config.professionId) ?? PROFESSIONS[0]
  const startExp = prof.expenses.reduce((a, e) => a + e.amount, 0)
  const [nextEco, rng] = nextEconomy('stable', 1, seed | 0)
  const s: GameState = {
    seed,
    rng,
    turn: 1,
    maxTurns: config.maxTurns ?? MAX_TURNS,
    status: { kind: 'playing' },
    phase: 'action',
    professionId: prof.id,
    salary: prof.salary,
    expenses: prof.expenses.map((e) => ({ ...e })),
    expenseFloor: Math.floor((startExp * 60) / 100),
    cash: prof.startingCash,
    loans: [],
    board: [],
    boardSlots: BOARD_SLOTS,
    market: { offers: [], rerollsThisTurn: 0 },
    cycle: { current: 'stable', next: nextEco, monthsInState: 1 },
    event: null,
    pendingStake: 0,
    winStreak: 0,
    lastPassive: 0,
    lastSettledTurn: 0,
    lastSettlement: null,
    log: [],
    nextId: 1,
  }
  return log(startMonth(s), 'neutral', `${prof.name}的第一個月。讓被動收入追上總支出！`)
}

export function step(s: GameState, a: GameAction): GameState {
  if (!selectCanDispatch(s, a)) return s
  switch (a.type) {
    case 'resolveEvent': {
      const ev = s.event!
      let next: GameState = s
      let cashAtSettlement = 0
      let outcome = ''
      if (ev.eventId === 'E09') {
        if (a.choice === 'A') {
          next = { ...s, expenses: [...s.expenses, { id: `rent-up-${s.nextId}`, label: '房東漲租', amount: 150 }] }
          outcome = '支出 +150（永久）'
        } else { cashAtSettlement = -1200; outcome = '搬家，結算時 −1,200' }
      } else if (ev.eventId === 'E10') {
        if (a.choice === 'A') { cashAtSettlement = -1000; next = { ...s, pendingStake: 1000 }; outcome = '投入 1,000，下月揭曉' }
        else outcome = '不投，冷眼旁觀'
      } else if (ev.eventId === 'E11') {
        if (a.choice === 'A') { next = { ...s, board: [...s.board, { uid: `u${s.nextId}`, cardId: 'X1', boughtTurn: s.turn }] }; outcome = '獲得「老家車庫」' }
        else outcome = '婉拒了'
      }
      next = { ...next, phase: 'action', event: { ...ev, choice: a.choice, cashAtSettlement, outcome } }
      return log(next, 'neutral', `${eventById(ev.eventId).name}：${outcome}`)
    }
    case 'buyOffer': {
      const pv = selectBuyPreview(s, a.index, a.replaceUid)!
      let next = a.replaceUid ? applySell(s, a.replaceUid) : s
      const uid = `u${s.nextId}`
      const loans: Loan[] = pv.newLoan > 0 ? [...next.loans, { id: `loan-${uid}`, kind: 'asset', principal: pv.newLoan, rateBp: RATE_BP.asset, assetUid: uid }] : next.loans
      const offers = next.market.offers.map((o, i) => (i === a.index ? null : o))
      next = { ...next, cash: next.cash - pv.downPayment, loans, board: [...next.board, { uid, cardId: pv.card.id, boughtTurn: s.turn }], market: { ...next.market, offers } }
      return log(next, 'good', `買入「${pv.card.name}」，頭期 ${fmt(pv.downPayment)}${pv.newLoan ? `，貸款 ${fmt(pv.newLoan)}` : ''}`)
    }
    case 'sellAsset': {
      const sp = selectSellPreview(s, a.uid)
      const name = cardById(s.board.find((b) => b.uid === a.uid)!.cardId).name
      return log(applySell(s, a.uid), sp.net >= 0 ? 'good' : 'bad', `賣出「${name}」，入帳 ${sp.net >= 0 ? '+' : '−'}${fmt(sp.net)}`)
    }
    case 'moveAsset': {
      const board = [...s.board]
      const i = board.findIndex((b) => b.uid === a.uid)
      const [item] = board.splice(i, 1)
      board.splice(a.toIndex, 0, item)
      return { ...s, board }
    }
    case 'takeLoan':
      return log(addPersonal(s, 'personal', a.amount), 'neutral', `借信貸 ${fmt(a.amount)}（月利率 1.5%）`)
    case 'repayLoan': {
      const loans = s.loans.map((l) => (l.id === a.loanId ? { ...l, principal: l.principal - a.amount } : l)).filter((l) => l.principal > 0)
      return log({ ...s, cash: s.cash - a.amount, loans }, 'good', `還款 ${fmt(a.amount)}`)
    }
    case 'rerollMarket': {
      const cost = selectRerollCost(s)
      const paid = { ...s, cash: s.cash - cost, market: { ...s.market, rerollsThisTurn: s.market.rerollsThisTurn + 1 } }
      // Month 1 has a fixed tutorial market; rerolling draws from the normal pool.
      const drawn = drawMarket({ ...paid, turn: Math.max(2, s.turn) })
      return log({ ...drawn, turn: s.turn }, 'neutral', `重抽市場 −${fmt(cost)}`)
    }
    case 'endTurn': {
      const pv = selectSettlementPreview(s)
      let next: GameState = s
      let stakeReturn = 0
      if (s.pendingStake > 0) {
        const [r, rng] = rand(s.rng)
        stakeReturn = [0, 500, 2000, 3000][Math.floor(r * 4)]
        next = { ...next, rng, pendingStake: 0 }
      }
      const eventCash = pv.eventCash + stakeReturn
      const net = pv.salary + pv.passive - pv.totalExpense + eventCash
      const cashBefore = s.cash
      next = { ...next, cash: s.cash + net }
      let emergencyLoan = 0
      let status: GameState['status'] = { kind: 'playing' }
      if (next.cash < 0) {
        const need = Math.ceil(-next.cash / LOAN_STEP) * LOAN_STEP
        if (need <= selectCreditHeadroom(next)) {
          emergencyLoan = need
          next = addPersonal(next, 'emergency', need)
        } else status = { kind: 'lost', reason: 'bankrupt' }
      }
      const winStreak = pv.passive >= pv.totalExpense ? s.winStreak + 1 : 0
      if (status.kind === 'playing' && winStreak >= WIN_STREAK) status = { kind: 'won', turn: s.turn }
      if (status.kind === 'playing' && s.turn >= s.maxTurns) status = { kind: 'lost', reason: 'timeout' }
      next = {
        ...next,
        status,
        winStreak,
        lastPassive: pv.passive,
        lastSettledTurn: s.turn,
        lastSettlement: { ...pv, eventCash, net, turn: s.turn, cashBefore, cashAfter: next.cash, emergencyLoan, winStreak },
      }
      next = log(next, net >= 0 ? 'good' : 'bad', `第 ${s.turn} 月結算：本月淨 ${net >= 0 ? '+' : '−'}${fmt(net)}${stakeReturn ? `（迷因幣返還 ${fmt(stakeReturn)}）` : ''}`)
      if (emergencyLoan) next = log(next, 'bad', `現金見底，自動借緊急信貸 ${fmt(emergencyLoan)}（月利率 3%）`)
      if (status.kind === 'won') return log(next, 'good', '你已脫離老鼠賽跑！')
      if (status.kind === 'lost') return log(next, 'bad', status.reason === 'bankrupt' ? '破產：信用額度不足以補足現金。' : '時間到：24 個月內未能脫離。')
      if (winStreak > 0) next = log(next, 'good', `被動收入 ≥ 總支出！勝利燈 ${winStreak}/${WIN_STREAK}`)
      return startMonth({ ...next, turn: s.turn + 1, event: null })
    }
  }
}
