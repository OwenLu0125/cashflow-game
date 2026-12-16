/**
 * Engine state → UI view model. Pure functions; every number comes from an engine selector
 * or engine state. Where the engine API has no selector for something the UI shows, the gap
 * is marked `API GAP` and filled WITHOUT re-implementing rules (usually by asking the engine
 * about a hypothetical state, e.g. the result of a dry-run `dispatch`).
 */
import * as E from './engine.ts'
import { multiplier } from '../format.ts'
import type {
  BuyPreview, CardDef, Economy, EventDef, GamePhase, GameStatus, LogEntry, Loan, Money, MonthEvent,
  Profession, SellPreview, Settlement, SettlementBreakdown, SettlementCardLine,
} from './types.ts'

const cfg = E.DEFAULT_CONFIG
const n = (v: number) => Math.abs(v).toLocaleString('en-US')
const sgn = (v: number) => `${v < 0 ? '−' : '+'}${n(v)}`
const pctFromPermille = (p: number) => `${(p / 1000).toString()}`
const TAG_LABEL: Record<CardDef['tag'], string> = { property: '房產', market: '市場', physical: '實體', digital: '數位', frugal: '節流' }
const CYCLE_LABEL: Record<Economy, string> = { stable: '平穩', boom: '繁榮', recession: '衰退' }

// ───────────── config → display (formatting only) ─────────────

export function cardView(id: string): CardDef {
  const d = E.cardDef(id)
  const fx: string[] = []
  if (d.cycleCashflow) for (const [cy, p] of Object.entries(d.cycleCashflow)) fx.push(`${CYCLE_LABEL[cy as Economy]}時現金流 ×${pctFromPermille(p!)}`)
  if (d.synergy) fx.push(`每張其他${TAG_LABEL[d.synergy.tag]} +${n(d.synergy.amount)}`)
  if (d.multAdd) fx.push(`複利 +${pctFromPermille(d.multAdd)}`)
  if (d.multTimes) fx.push(`複利 ×${pctFromPermille(d.multTimes)}（放越右邊越強）`)
  if (d.ignoresCycle) fx.push('買賣價不受景氣影響')
  if (d.unique) fx.push('限持有 1 張')
  if (d.tier === 0) fx.push('事件獲得')
  return {
    id: d.id, name: d.name, tag: d.tag, tier: d.tier, price: d.price, downPct: d.downPaymentPct, cashflow: d.cashflow,
    effectText: fx.join('，'), multAdd: d.multAdd, multMul: d.multTimes,
    expenseChange: d.expenseReduction ? -d.expenseReduction : undefined, unique: d.unique,
  }
}

/** Flavour copy per profession (no numbers — those come from config). */
const PROFESSION_COPY: Record<string, { perk: string; difficulty: string }> = {
  nurse: { perk: '穩定薪水，標準開局', difficulty: '普通' },
  rider: { perk: '起步現金少，支出最低', difficulty: '普通' },
  engineer: { perk: '', difficulty: '偏難' },
}

export function professionView(id: string): Profession {
  const p = cfg.professions.find((x) => x.id === id)!
  const copy = PROFESSION_COPY[id] ?? { perk: '', difficulty: '' }
  const perk = p.digitalCashflowPct !== 100 ? `「數位」卡現金流 ${sgn(p.digitalCashflowPct - 100)}%` : copy.perk
  return { id: p.id, name: p.name, salary: p.salary, startingCash: p.startingCash, expenses: p.expenses.map((e) => ({ ...e })), perk, difficulty: copy.difficulty }
}
export const PROFESSIONS: Profession[] = cfg.professions.map((p) => professionView(p.id))

function effectText(fx: E.EventEffect): string {
  switch (fx.type) {
    case 'cash': return `結算時現金 ${sgn(fx.amount)}`
    case 'cashSalaryMultiple': return `結算時現金 + ${fx.times} 個月薪資`
    case 'salaryRaise': return `月薪 +${fx.pct}%`
    case 'expensePermanent': return `每月支出 ${sgn(fx.amount)}（永久）`
    case 'cashPerTag': return `每張${TAG_LABEL[fx.tag]}卡 ${sgn(fx.amount)}`
    case 'loseCardElseCash': return `失去「${E.cardDef(fx.cardId).name}」，沒有則現金 ${sgn(fx.amount)}`
    case 'passiveTax': return `現金 − 被動收入 × ${fx.pct}%`
    case 'gamble': return `投入 ${n(fx.cost)}，下月結算隨機返還 ${fx.payouts.map(n).join('／')}`
    case 'gainCard': return `獲得「${E.cardDef(fx.cardId).name}」（佔 1 格）`
  }
}

export function eventView(id: string): EventDef {
  const e = cfg.events.find((x) => x.id === id)!
  return {
    id: e.id, name: e.name, kind: e.type,
    text: e.type === 'choice' ? (e.options ?? []).map((o) => `${o.id}：${o.effects.map(effectText).join('；') || '不做任何事'}`).join('　') : (e.effects ?? []).map(effectText).join('；'),
    choices: e.options?.map((o) => ({ id: o.id as 'A' | 'B', label: o.label })),
  }
}

// ───────────── view model ─────────────

export interface BoardCardView {
  id: string
  index: number
  card: CardDef
  effectiveCashflow: Money
  multBefore: number
  multAfter: number
  isNew: boolean
  sell: SellPreview
  canMoveLeft: boolean
  canMoveRight: boolean
}

export interface GameView {
  turn: number
  maxTurns: number
  status: GameStatus
  archetype: E.ArchetypeId | null
  phase: GamePhase
  profession: Profession
  cash: Money
  salary: Money
  settlement: SettlementBreakdown
  /** D-005 baseline passive / total expense in bps (engine escapeProgress ‰ × 10, capped at 100%). */
  progressBps: number
  /** Actual − baseline passive (boom bonus > 0, recession < 0). Doesn't count toward winning. */
  economyBonus: Money
  winStreak: number
  winStreakTarget: number
  economy: { current: Economy; next: Economy }
  creditLimit: Money
  debt: Money
  maxBorrow: Money
  loans: (Loan & { interest: Money })[]
  repayable: { loan: Loan; interest: Money; canRepayStep: boolean; canRepayAll: boolean; step: Money }[]
  canBorrow: boolean
  loanStep: Money
  offers: (BuyPreview | null)[]
  board: BoardCardView[]
  boardSlots: number
  rerollCost: Money
  canReroll: boolean
  event: (MonthEvent & { def: EventDef; canChoose: Record<'A' | 'B', boolean> }) | null
  canSettle: boolean
  settleBlockedReason?: string
  lastSettlement: Settlement | null
  log: LogEntry[]
}

const BUY_REASON: Record<string, string> = {
  insufficient_cash: '現金不足', credit_limit: '信用額度不足', board_full: '資產板已滿，選一張替換', unique_owned: '同名節流卡限持有 1 張', sold_out: '已售出',
}

function loanView(s: E.GameState, l: E.GameState['loans'][number]): Loan {
  const asset = l.assetUid ? s.board.find((a) => a.uid === l.assetUid) : undefined
  const kind = l.kind === 'asset' ? 'mortgage' : l.kind === 'personal' ? 'bank' : 'emergency'
  const name = asset ? `${E.cardDef(asset.cardId).name}貸款` : l.kind === 'personal' ? '信貸' : l.kind === 'emergency' ? '緊急信貸' : '資產貸款'
  return { id: l.id, kind, name, principal: l.principal, monthlyRateBps: l.rateBp, assetId: l.assetUid }
}

/** Dry-run an action through the real engine (pure; input untouched). */
const tryStep = (s: E.GameState, a: E.GameAction) => E.dispatch(s, a)

/**
 * Buy preview for offer `index`, optionally replacing board asset `replaceUid` first.
 * API GAP: engine has no atomic replace / replace preview and previewBuy has no baseline passive;
 * we dry-run SELL_ASSET + BUY_OFFER through dispatch and read selectors off the resulting state.
 */
export function offerView(s: E.GameState, index: number, replaceUid?: string): BuyPreview | null {
  const id = s.market.offers[index]
  if (!id) return null
  const pv = E.previewBuy(s, index)!
  const base = replaceUid ? tryStep(s, { type: 'SELL_ASSET', turn: s.turn, uid: replaceUid }) : { state: s }
  let after: E.GameState | null = null
  let reason: string | undefined = base.error ? sellReason(s, replaceUid!) : undefined
  let unaffordable = false
  const shortfall = Math.max(0, pv.downPayment - base.state.cash)
  if (!base.error) {
    const r = tryStep(base.state, { type: 'BUY_OFFER', turn: s.turn, offerIndex: index })
    if (r.error) {
      const p2 = replaceUid ? E.previewBuy(base.state, index)! : pv
      unaffordable = r.error.code === 'INSUFFICIENT_CASH' || r.error.code === 'CREDIT_LIMIT'
      reason = r.error.code === 'WRONG_PHASE' ? '先處理本月事件'
        : r.error.code === 'GAME_OVER' ? '遊戲已結束'
        : r.error.code === 'INSUFFICIENT_CASH' ? `差 $${n(shortfall)}`
        : p2.disabledReason ? BUY_REASON[p2.disabledReason] : '目前無法買入'
    } else after = r.state
  }
  const needsReplace = !replaceUid && s.phase === 'action' && pv.disabledReason === 'board_full'
  const progressAfter = after ? E.escapeProgress(after) : pv.progressAfter
  const passiveAfter = after ? E.passiveIncome(after) : pv.passiveAfter
  const baselinePassiveBefore = E.baselinePassiveIncome(s)
  const baselinePassiveAfter = after ? E.baselinePassiveIncome(after) : baselinePassiveBefore
  const totalExpenseAfter = after ? E.previewSettlement(after).totalExpense : pv.totalExpenseAfter
  return {
    index,
    card: cardView(id),
    canBuy: !!after,
    reason,
    buyLabel: needsReplace ? '資產板已滿' : reason ?? '買入',
    unaffordable,
    needsReplace,
    downPayment: pv.downPayment,
    shortfall,
    newLoan: pv.loan,
    newInterest: E.loanInterest(pv.loan, cfg.assetLoanRateBp),
    passiveBefore: pv.passiveBefore,
    passiveAfter,
    baselinePassiveBefore,
    baselinePassiveAfter,
    baselinePassiveChange: baselinePassiveAfter - baselinePassiveBefore,
    totalExpenseBefore: pv.totalExpenseBefore,
    totalExpenseAfter,
    expenseChange: totalExpenseAfter - pv.totalExpenseBefore,
    progressBefore: pv.progressBefore * 10,
    progressAfter: progressAfter * 10,
    effectiveCashflow: passiveAfter - pv.passiveBefore,
  }
}

/** API GAP: availableActions.sellable has `enabled` but no reason; reasons are read off state. */
function sellReason(s: E.GameState, uid: string): string {
  const a = s.board.find((x) => x.uid === uid)
  if (s.phase === 'ended') return '遊戲已結束'
  if (s.phase === 'event') return '先處理本月事件'
  if (!a) return '沒有這張資產'
  if (a.boughtTurn >= s.turn) return '購入當月不可賣'
  return '現金不足以清償貸款'
}

function sellView(s: E.GameState, uid: string, enabled: boolean): SellPreview {
  const a = s.board.find((x) => x.uid === uid)!
  const price = E.salePrice(s, a)
  const net = E.saleProceeds(s, a)
  return { assetId: uid, canSell: enabled, reason: enabled ? undefined : sellReason(s, uid), price, loanPayoff: price - net, net }
}

function eventStateView(s: E.GameState): MonthEvent | null {
  if (!s.event) return null
  const def = cfg.events.find((e) => e.id === s.event!.eventId)!
  const choice = (s.event.optionId as 'A' | 'B' | null) ?? null
  let outcome: string
  if (def.type === 'choice' && !s.event.resolved) outcome = '等待你的決定'
  else if (def.type === 'choice') outcome = def.options?.find((o) => o.id === choice)?.label ?? ''
  else outcome = s.event.cash ? `結算時現金 ${sgn(s.event.cash)}` : (def.effects ?? []).map(effectText).join('；')
  return { eventId: def.id, choice: s.event.resolved ? choice : null, cashAtSettlement: s.event.cash, outcome }
}

export function breakdownView(s: E.GameState): SettlementBreakdown {
  const breakdown = E.settlementBreakdown(s)
  return {
    lines: breakdown.slots.map(({ uid, cardId, ...slot }) => ({ ...slot, assetId: uid, templateId: cardId })),
    base: breakdown.base, mult: breakdown.mult, passive: breakdown.passive, baselinePassive: breakdown.baselinePassive,
    expenses: breakdown.expenses, interest: breakdown.loanInterest, totalExpense: breakdown.totalExpense,
    salary: breakdown.salary, eventCash: breakdown.eventCash, net: breakdown.netCashflow,
  }
}

export function settlementCardEffects(line: SettlementCardLine) {
  return {
    cashflowPop: line.baseCashflow === 0 ? '0' : sgn(line.baseCashflow),
    steps: line.multiplierSteps.map((step) => ({ ...step, stamp: multiplier(step.multAfter) })),
  }
}

/**
 * API GAP: SettlementReport has no per-card lines or net. `before` is the state the END_TURN was
 * dispatched from; its board breakdown is exactly what was settled.
 */
export function settlementView(before: E.GameState | null, s: E.GameState): Settlement | null {
  const r = s.lastSettlement
  if (!r) return null
  return {
    lines: before && before.turn === r.turn ? breakdownView(before).lines : [],
    base: r.base, mult: r.mult, passive: r.passive, baselinePassive: r.baselinePassive, expenses: r.expenses,
    interest: r.interest, totalExpense: r.totalExpense, salary: r.salary, eventCash: r.eventCash + r.payout,
    net: r.cashAfter - r.emergencyLoan - r.cashBefore,
    turn: r.turn, cashBefore: r.cashBefore, cashAfter: r.cashAfter, emergencyLoan: r.emergencyLoan, winStreak: s.winStreak,
  }
}

function boardView(s: E.GameState, lines: SettlementCardLine[], av: ReturnType<typeof E.availableActions>): BoardCardView[] {
  const sellable = new Map(av.sellable.map((x) => [x.uid, x.enabled]))
  return s.board.map((a, index) => ({
    id: a.uid,
    index,
    card: cardView(a.cardId),
    effectiveCashflow: lines[index].baseCashflow,
    multBefore: lines[index].multBefore,
    multAfter: lines[index].multAfter,
    isNew: a.boughtTurn === s.turn,
    sell: sellView(s, a.uid, sellable.get(a.uid) ?? false),
    canMoveLeft: av.canMove && index > 0,
    canMoveRight: av.canMove && index < s.board.length - 1,
  }))
}

export function deriveView(s: E.GameState, settledFrom: E.GameState | null, log: LogEntry[]): GameView {
  const av = E.availableActions(s)
  const settlement = breakdownView(s)
  // The ending receipt can use the saved report even without a playback snapshot.
  const lastSettlement = settledFrom || s.status.kind !== 'playing' ? settlementView(settledFrom, s) : null
  const step = av.loan.step
  const ev = eventStateView(s)
  return {
    turn: s.turn,
    maxTurns: s.maxTurns,
    status: s.status,
    archetype: s.status.kind !== 'playing' ? E.classifyArchetype(s) : null,
    phase: s.phase,
    profession: professionView(s.profession.id),
    cash: s.cash,
    salary: s.salary,
    settlement,
    progressBps: E.escapeProgress(s) * 10,
    economyBonus: settlement.passive - settlement.baselinePassive,
    winStreak: s.winStreak,
    winStreakTarget: cfg.winStreakRequired,
    economy: { current: s.cycle.current, next: s.cycle.next },
    creditLimit: E.creditLimit(s),
    debt: E.totalDebt(s),
    maxBorrow: av.loan.maxBorrow,
    loans: s.loans.map((l) => ({ ...loanView(s, l), interest: E.loanInterest(l.principal, l.rateBp) })),
    repayable: av.repayable.map((r) => {
      const l = s.loans.find((x) => x.id === r.loanId)!
      const stepAmt = Math.min(step, l.principal)
      // Validity (1,000 steps or full principal, cash) is the engine's call: dry-run REPAY_LOAN instead of
      // reading maxRepay (fixed in engine PR #8) or duplicating the rule.
      const ok = (amount: Money) => !E.dispatch(s, { type: 'REPAY_LOAN', turn: s.turn, loanId: l.id, amount, requestId: 'ui-preview' }).error
      return { loan: loanView(s, l), interest: E.loanInterest(l.principal, l.rateBp), step: stepAmt, canRepayStep: ok(stepAmt), canRepayAll: ok(l.principal) }
    }),
    canBorrow: av.phase === 'action' && av.loan.canBorrow,
    loanStep: step,
    offers: s.market.offers.map((_, i) => offerView(s, i)),
    board: boardView(s, settlement.lines, av),
    boardSlots: s.boardSlots,
    rerollCost: av.rerollCost,
    canReroll: av.canReroll,
    event: ev
      ? {
          ...ev,
          def: eventView(ev.eventId),
          canChoose: {
            A: av.eventOptions.find((o) => o.id === 'A')?.enabled ?? false,
            B: av.eventOptions.find((o) => o.id === 'B')?.enabled ?? false,
          },
        }
      : null,
    canSettle: av.canEndTurn,
    settleBlockedReason: s.status.kind !== 'playing' ? '遊戲已結束' : s.phase === 'event' ? '先處理事件' : undefined,
    lastSettlement,
    log,
  }
}

// ───────────── event feed (API GAP: engine log = SettlementReport[] only) ─────────────

let feedId = 1
export function feedFor(prev: E.GameState, next: E.GameState, a: E.GameAction): LogEntry[] {
  if (prev === next) return []
  const out: LogEntry[] = []
  const push = (tone: LogEntry['tone'], text: string, turn = prev.turn) => out.push({ id: feedId++, turn, tone, text })
  const dc = next.cash - prev.cash
  switch (a.type) {
    case 'BUY_OFFER': {
      const id = prev.market.offers[a.offerIndex]!
      push('good', `買入「${E.cardDef(id).name}」，現金 ${sgn(dc)}`)
      break
    }
    case 'SELL_ASSET': {
      const asset = prev.board.find((x) => x.uid === a.uid)!
      push(dc >= 0 ? 'good' : 'bad', `賣出「${E.cardDef(asset.cardId).name}」，入帳 ${sgn(dc)}`)
      break
    }
    case 'MOVE_ASSET': break
    case 'TAKE_LOAN': push('neutral', `借信貸 ${n(a.amount)}`); break
    case 'REPAY_LOAN': push('good', `還款 ${n(a.amount)}`); break
    case 'REROLL_MARKET': push('neutral', `重抽市場 ${sgn(dc)}`); break
    case 'RESOLVE_EVENT': {
      const e = cfg.events.find((x) => x.id === prev.event?.eventId)
      push('neutral', `${e?.name ?? '事件'}：${e?.options?.find((o) => o.id === a.optionId)?.label ?? a.optionId}`)
      break
    }
    case 'END_TURN': {
      const r = next.lastSettlement!
      const net = r.cashAfter - r.emergencyLoan - r.cashBefore
      push(net >= 0 ? 'good' : 'bad', `第 ${r.turn} 月結算：本月淨 ${sgn(net)}${r.payout ? `（含返還 ${n(r.payout)}）` : ''}`)
      if (r.emergencyLoan) push('bad', `現金見底，自動借緊急信貸 ${n(r.emergencyLoan)}`)
      if (next.status.kind === 'won') push('good', '你已脫離老鼠賽跑！')
      else if (next.status.kind === 'lost') push('bad', next.status.reason === 'bankrupt' ? '破產：信用額度不足以補足現金。' : '時間到：未能在期限內脫離。')
      else {
        if (next.winStreak > 0) push('good', `基準被動收入 ≥ 總支出！勝利燈 ${next.winStreak}/${cfg.winStreakRequired}`)
        out.push(...monthStartFeed(next))
      }
      break
    }
  }
  return out
}

export function monthStartFeed(s: E.GameState): LogEntry[] {
  const out: LogEntry[] = []
  out.push({ id: feedId++, turn: s.turn, tone: 'neutral', text: `第 ${s.turn} 月：景氣${CYCLE_LABEL[s.cycle.current]}，下月預告${CYCLE_LABEL[s.cycle.next]}` })
  const ev = eventStateView(s)
  if (ev) {
    const def = cfg.events.find((e) => e.id === ev.eventId)!
    out.push({ id: feedId++, turn: s.turn, tone: def.type === 'luck' ? 'good' : def.type === 'mishap' ? 'bad' : 'neutral', text: `本月事件：${def.name}${def.type === 'choice' ? '（需抉擇）' : `｜${ev.outcome}`}` })
  }
  return out
}
