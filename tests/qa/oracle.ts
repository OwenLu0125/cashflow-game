/**
 * QA 獨立參考實作（oracle）— 只含純公式，完全依規格文件手寫，不匯入、不複製 src/engine。
 *
 * 規則出處縮寫：
 *   GD  = docs/GAME_DESIGN.md       BAL = docs/BALANCE.md       DEC = docs/DECISIONS.md
 * 行號為 2026-12-05 `main` @ 6bec0fe 的行號；文件若再改版，請同步更新此處註解。
 *
 * 整數運算：全程只用整數。floorDiv / ceilDiv 以 `%` 實作，避免浮點除法誤差。
 */

// ---------------------------------------------------------------------------
// 基本整數運算
// ---------------------------------------------------------------------------

/** floor(a / b)，b > 0，a 可為負數。 */
export function floorDiv(a: number, b: number): number {
  const r = ((a % b) + b) % b
  return (a - r) / b + 0 // + 0 把 -0 正規化成 0
}

/** ceil(a / b)，b > 0，a 可為負數。 */
export function ceilDiv(a: number, b: number): number {
  return -floorDiv(-a, b) + 0
}

// ---------------------------------------------------------------------------
// 常數（BAL §2，第 32–46 行；GD §0，第 12–24 行）
// ---------------------------------------------------------------------------

export type Cycle = 'stable' | 'boom' | 'recession'
export type Tag = 'property' | 'market' | 'physical' | 'digital' | 'frugal'

export const SPEC = {
  maxTurns: 24, //                      BAL L36；GD L14
  winStreakRequired: 2, //              BAL L37；DEC D-004（L30）
  boardSlots: 5, //                     BAL L38
  marketOffers: 3, //                   BAL L39
  rerollBase: 200, //                   BAL L40：重抽 200，同月每次 +200
  rerollStep: 200,
  creditSalaryMultiple: 1, //           BAL §2 信用額度（D-006 重新平衡）；GD §1
  creditPassiveMultiple: 2,
  assetLoanRateBp: 50, //               BAL L42
  personalLoanStep: 1000, //            BAL L43
  personalLoanRateBp: 150,
  emergencyLoanStep: 1000, //           BAL L44
  emergencyLoanRateBp: 800, //          BAL §2：緊急信貸 8%／月
  sellBasePct: 75, //                   BAL §2 賣出價 75%；GD §3
  expenseFloorPct: 60, //               BAL L30；GD L43
  startMult: 1000, //                   BAL L46；GD §2 L53
} as const

/** 景氣係數（BAL L50–54）。單位：百分比。 */
export const CYCLES: Record<Cycle, { buyPct: number; sellPct: number }> = {
  stable: { buyPct: 100, sellPct: 100 },
  boom: { buyPct: 110, sellPct: 110 },
  recession: { buyPct: 85, sellPct: 80 },
}

// ---------------------------------------------------------------------------
// 卡片表（BAL §3，第 62–83 行；老家車庫見 BAL L101）
// ---------------------------------------------------------------------------

export interface CardSpec {
  id: string
  tag: Tag
  tier: 0 | 1 | 2 | 3
  price: number
  /** 頭期百分比（100 = 全額現金）。 */
  downPct: number
  /** 卡面月現金流。 */
  cashflow: number
  /** 特定景氣下的現金流係數（千分比），例如停車位繁榮 ×1.5 = 1500。 */
  cycleCashflow?: Partial<Record<Cycle, number>>
  /** 協同：每張「其他」持有的同標籤卡 + amount（BAL L65/L74/L78「每張其他…」）。 */
  synergy?: { tag: Tag; amount: number }
  /** 複利 +x（千分比）。 */
  multAdd?: number
  /** 複利 ×y（千分比）。 */
  multTimes?: number
  /** 支出減少（節流卡）。 */
  expenseReduction?: number
  /** 同名限持 1 張（BAL L81–83；GD L81）。 */
  unique?: boolean
  /** 買賣價不受景氣影響（公債 M5，BAL L70）。 */
  ignoresCycle?: boolean
}

const c = (x: CardSpec): CardSpec => x

export const CARDS: Record<string, CardSpec> = {
  H1: c({ id: 'H1', tag: 'property', tier: 1, price: 6000, downPct: 20, cashflow: 480 }),
  H3: c({ id: 'H3', tag: 'property', tier: 1, price: 4000, downPct: 25, cashflow: 300, cycleCashflow: { boom: 1500 } }),
  H2: c({ id: 'H2', tag: 'property', tier: 2, price: 15000, downPct: 20, cashflow: 1260 }),
  H5: c({ id: 'H5', tag: 'property', tier: 2, price: 12000, downPct: 20, cashflow: 720, synergy: { tag: 'property', amount: 140 } }),
  H4: c({ id: 'H4', tag: 'property', tier: 3, price: 32000, downPct: 20, cashflow: 2790 }),
  M1: c({ id: 'M1', tag: 'market', tier: 1, price: 3000, downPct: 100, cashflow: 140, multAdd: 100 }),
  M2: c({ id: 'M2', tag: 'market', tier: 1, price: 5000, downPct: 100, cashflow: 590, cycleCashflow: { recession: 500 } }),
  M5: c({ id: 'M5', tag: 'market', tier: 1, price: 5000, downPct: 100, cashflow: 450, ignoresCycle: true }),
  M4: c({ id: 'M4', tag: 'market', tier: 2, price: 8000, downPct: 100, cashflow: 0, multTimes: 1200 }),
  B1: c({ id: 'B1', tag: 'physical', tier: 1, price: 2500, downPct: 100, cashflow: 360 }),
  B5: c({ id: 'B5', tag: 'physical', tier: 1, price: 2000, downPct: 100, cashflow: 230, synergy: { tag: 'physical', amount: 50 } }),
  B2: c({ id: 'B2', tag: 'physical', tier: 2, price: 9000, downPct: 100, cashflow: 1200 }),
  B3: c({ id: 'B3', tag: 'physical', tier: 2, price: 16000, downPct: 50, cashflow: 2300 }),
  B7: c({ id: 'B7', tag: 'physical', tier: 3, price: 45000, downPct: 30, cashflow: 4120 }),
  D1: c({ id: 'D1', tag: 'digital', tier: 1, price: 1200, downPct: 100, cashflow: 140, synergy: { tag: 'digital', amount: 70 } }),
  D2: c({ id: 'D2', tag: 'digital', tier: 1, price: 4000, downPct: 100, cashflow: 520 }),
  D3: c({ id: 'D3', tag: 'digital', tier: 2, price: 10000, downPct: 100, cashflow: 840 }),
  F1: c({ id: 'F1', tag: 'frugal', tier: 1, price: 800, downPct: 100, cashflow: 0, expenseReduction: 120, unique: true }),
  F2: c({ id: 'F2', tag: 'frugal', tier: 1, price: 400, downPct: 100, cashflow: 0, expenseReduction: 80, unique: true }),
  F3: c({ id: 'F3', tag: 'frugal', tier: 2, price: 5000, downPct: 100, cashflow: 0, expenseReduction: 150, multAdd: 50, unique: true }),
  /** E11 老家車庫（BAL §4 E11）：房產、月現金流 180、價格 2,000、無貸款。 */
  G1: c({ id: 'G1', tag: 'property', tier: 0, price: 2000, downPct: 100, cashflow: 180 }),
}

/** 職業（BAL §1，第 23–27 行）。 */
export const PROFESSIONS = {
  nurse: { salary: 3000, expenseItems: [1000, 1400, 200], startingCash: 3000, digitalPct: 100 },
  rider: { salary: 2325, expenseItems: [700, 1100], startingCash: 1000, digitalPct: 100 },
  engineer: { salary: 3900, expenseItems: [1500, 1400, 600], startingCash: 3000, digitalPct: 125 },
} as const

export const sumOf = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0)

// ---------------------------------------------------------------------------
// 買入 / 賣出（GD §3，第 78–79 行）
// ---------------------------------------------------------------------------

/** 該卡此景氣下的買價係數（%）。公債無視景氣（BAL L70）。 */
export function buyPct(card: CardSpec, cycle: Cycle): number {
  return card.ignoresCycle ? 100 : CYCLES[cycle].buyPct
}

/** 該卡此景氣下的賣價係數（%）。 */
export function sellPct(card: CardSpec, cycle: Cycle): number {
  return card.ignoresCycle ? 100 : CYCLES[cycle].sellPct
}

/** 景氣成交價 = floor(價格 × 買價係數 / 100)（GD L78；DEC D-005 L38）。 */
export function dealPrice(card: CardSpec, cycle: Cycle): number {
  return floorDiv(card.price * buyPct(card, cycle), 100)
}

/** 頭期 = ceil(價格 × 景氣買價係數 × 頭期% / 100)（GD L78）→ 兩個百分比相乘，故除以 10,000。 */
export function downPayment(card: CardSpec, cycle: Cycle): number {
  return ceilDiv(card.price * buyPct(card, cycle) * card.downPct, 10_000)
}

/** 資產貸款本金 = 景氣成交價 − 頭期（GD L78；DEC D-005 L38）。不會為負。 */
export function assetLoanPrincipal(card: CardSpec, cycle: Cycle): number {
  return Math.max(0, dealPrice(card, cycle) - downPayment(card, cycle))
}

/** 售價 = floor(原價 × 75% × 景氣賣價係數)（GD §3；BAL §2；A10：公債景氣係數視為 100%，折價仍 75%）。 */
export function sellPrice(card: CardSpec, cycle: Cycle): number {
  return floorDiv(card.price * SPEC.sellBasePct * sellPct(card, cycle), 10_000)
}

/** 賣出後入帳現金 = 售價 − 該資產貸款本金（GD L79：先清償貸款，餘額入現金；可為負）。 */
export function saleProceeds(card: CardSpec, cycle: Cycle, loanPrincipal: number): number {
  return sellPrice(card, cycle) - loanPrincipal
}

/**
 * 能否賣出（GD L79）：購入當月不可賣；若餘額為負，需現金足夠。
 * boughtTurn < currentTurn 才可賣。
 */
export function canSell(args: {
  boughtTurn: number
  currentTurn: number
  cash: number
  proceeds: number
}): boolean {
  if (args.boughtTurn >= args.currentTurn) return false
  return args.cash + args.proceeds >= 0
}

/** 第 n 次重抽的費用（n 從 0 起算）：200、400、600…（BAL L40；GD L18「同月每次 +200」）。 */
export function rerollCost(rerollsSoFarThisMonth: number): number {
  return SPEC.rerollBase + SPEC.rerollStep * rerollsSoFarThisMonth
}

// ---------------------------------------------------------------------------
// 利息、信用額度（GD L44、L47、§2 步驟 4）
// ---------------------------------------------------------------------------

/** 單筆貸款月利息 = ceil(本金 × bp / 10000)（GD L44、L58）。 */
export function loanInterest(principal: number, rateBp: number): number {
  if (principal <= 0) return 0
  return ceilDiv(principal * rateBp, 10_000)
}

export interface LoanSpec {
  principal: number
  rateBp: number
}

/** 利息 = Σ ceil(本金_i × bp_i / 10000)（GD §2 步驟 4，L58）。各筆各自進位，非總和進位。 */
export function totalInterest(loans: readonly LoanSpec[]): number {
  return sumOf(loans.map((l) => loanInterest(l.principal, l.rateBp)))
}

/** 信用額度 = 1 × 薪資 + 2 × 上次結算「實際」被動收入（含景氣加成；GD §1、§8.1 A6／QA A-1；BAL §2）。 */
export function creditLimit(salary: number, lastSettledPassive: number): number {
  return SPEC.creditSalaryMultiple * salary + SPEC.creditPassiveMultiple * lastSettledPassive
}

// ---------------------------------------------------------------------------
// 被動收入與複利倍率（GD §2 步驟 1–3，第 53–59 行；排序說明 L72）
// ---------------------------------------------------------------------------

export interface PassiveResult {
  /** 每張卡實際貢獻（含景氣係數、協同、職業加成），由左到右。 */
  cards: number[]
  base: number
  mult: number
  passive: number
}

/**
 * 資產板由左到右逐張套用（GD L54–59）：
 *   card_cf = 卡面 × 景氣係數(若有) + 協同；工程師數位卡 card_cf = floor(card_cf × 125 / 100)
 *   base += card_cf
 *   「複利 +x」：mult += x
 *   「複利 ×y」：mult = floor(mult × y / 1000)（每張套用後立即 floor）
 *   passive = floor(base × mult / 1000)
 *
 * 規格未寫景氣係數乘法的捨入；此處以 floor 處理（目前所有卡面數字相乘後皆為整數，見 A-5）。
 * 協同「每張其他…」以整個資產板（不分左右）計數（規格未指定方向，見 A-6）。
 */
export function boardPassive(
  board: readonly CardSpec[],
  ctx: { cycle: Cycle; digitalPct?: number },
): PassiveResult {
  const digitalPct = ctx.digitalPct ?? 100
  let base = 0
  let mult: number = SPEC.startMult
  const cards: number[] = []
  board.forEach((card, i) => {
    let cf = card.cashflow
    const factor = card.cycleCashflow?.[ctx.cycle]
    if (factor !== undefined) cf = floorDiv(cf * factor, 1000)
    if (card.synergy) {
      const others = board.filter((o, j) => j !== i && o.tag === card.synergy!.tag).length
      cf += card.synergy.amount * others
    }
    if (card.tag === 'digital') cf = floorDiv(cf * digitalPct, 100)
    base += cf
    cards.push(cf)
    if (card.multAdd) mult += card.multAdd
    if (card.multTimes) mult = floorDiv(mult * card.multTimes, 1000)
  })
  return { cards, base, mult, passive: floorDiv(base * mult, 1000) }
}

/** 基準被動收入：所有景氣係數視為平穩 100%（GD §2 步驟 8，L66；DEC D-005 L36）。職業加成仍計入。 */
export function baselinePassive(board: readonly CardSpec[], ctx: { digitalPct?: number } = {}): number {
  return boardPassive(board, { cycle: 'stable', digitalPct: ctx.digitalPct }).passive
}

// ---------------------------------------------------------------------------
// 支出（GD L43、L45）
// ---------------------------------------------------------------------------

/** 支出下限 = floor(開局支出 × 60%)（BAL L30；GD L43）。 */
export function expenseFloor(startExpenses: number): number {
  return floorDiv(startExpenses * SPEC.expenseFloorPct, 100)
}

/** 支出 = max(下限, 固定項目 + 事件永久增減 − 節流卡)（GD L43）。 */
export function monthlyExpenses(args: {
  itemsTotal: number
  delta: number
  board: readonly CardSpec[]
  floor: number
}): number {
  const reductions = sumOf(args.board.map((x) => x.expenseReduction ?? 0))
  return Math.max(args.floor, args.itemsTotal + args.delta - reductions)
}

/** 總支出 = 支出 + 利息（GD L45）。 */
export const totalExpenseOf = (expenses: number, interest: number): number => expenses + interest

/** 淨月現金流（HUD）= 薪資 + 被動收入 − 總支出（GD L48）。不含事件一次性金額。 */
export const monthlyNet = (salary: number, passive: number, totalExpense: number): number =>
  salary + passive - totalExpense

// ---------------------------------------------------------------------------
// 事件數字（BAL §4，第 91–102 行）
// ---------------------------------------------------------------------------

/** E02 加薪：月薪 +5%，floor 到 10 元（BAL L92）。 */
export function raisedSalary(salary: number): number {
  return floorDiv(floorDiv(salary * 105, 100), 10) * 10
}

/** E12 稅務提醒：現金 − floor(被動收入 × 10%)（BAL L102）。回傳為負值。 */
export function e12Tax(passive: number): number {
  return -floorDiv(passive * 10, 100)
}

// ---------------------------------------------------------------------------
// 淨值（B-5 用）
// ---------------------------------------------------------------------------

/**
 * 清算淨值 = 現金 + Σ 當前景氣下的賣出價 − 全部貸款本金。
 * 規格未定義「淨值」（見 A-3）；此為 QA 為 B-5（BAL L14）採用的操作型定義。
 */
export function liquidationNetWorth(args: {
  cash: number
  board: readonly CardSpec[]
  cycle: Cycle
  totalDebt: number
}): number {
  return args.cash + sumOf(args.board.map((x) => sellPrice(x, args.cycle))) - args.totalDebt
}

// ---------------------------------------------------------------------------
// 勝負判定（DEC D-004 L30–31、D-005 L36–37；GD §2 步驟 7–9，L64–69；流程 L35）
// ---------------------------------------------------------------------------

/**
 * 勝利檢查（GD L66–68；DEC D-005）：基準被動收入 ≥ 總支出（相等算達標）→ winStreak + 1，否則歸零。
 */
export function winCheck(args: { streakBefore: number; baselinePassive: number; totalExpense: number }): {
  met: boolean
  streak: number
  won: boolean
} {
  const met = args.baselinePassive >= args.totalExpense
  const streak = met ? args.streakBefore + 1 : 0
  return { met, streak, won: streak >= SPEC.winStreakRequired }
}

/** 緊急信貸需求：以 1,000 為單位補到現金 ≥ 0（GD L64）。 */
export function emergencyLoanNeeded(cash: number): number {
  if (cash >= 0) return 0
  return ceilDiv(-cash, SPEC.emergencyLoanStep) * SPEC.emergencyLoanStep
}

/** 現金 < 0 且信用額度不足以補足 → 破產（GD L23、L65；貸款本金合計「不得超過」額度，故相等仍可借）。 */
export function isBankrupt(args: {
  cash: number
  totalDebt: number
  creditLimit: number
}): boolean {
  if (args.cash >= 0) return false
  return args.totalDebt + emergencyLoanNeeded(args.cash) > args.creditLimit
}

export type OracleStatus =
  | { kind: 'playing' }
  | { kind: 'won' }
  | { kind: 'lost'; reason: 'timeout' | 'bankrupt' }

export interface SettleInput {
  turn: number
  maxTurns?: number
  cash: number
  salary: number
  expenseItemsTotal: number
  expenseDelta: number
  expenseFloor: number
  loans: readonly LoanSpec[]
  board: readonly CardSpec[]
  cycle: Cycle
  digitalPct?: number
  /** 「上次結算」的被動收入（用於信用額度，GD L47）。見 A-1。 */
  lastSettledPassive: number
  /** 本月事件一次性金額（GD L62）。 */
  eventCash: number
  /** 上月迷因幣返還等延遲入帳（BAL L100）；其餘情況為 0。 */
  payout?: number
  winStreak: number
}

export interface SettleResult {
  base: number
  mult: number
  passive: number
  baselinePassive: number
  expenses: number
  interest: number
  totalExpense: number
  monthlyNet: number
  cashBeforeEmergency: number
  emergencyLoan: number
  cashAfter: number
  bankrupt: boolean
  winConditionMet: boolean
  winStreak: number
  status: OracleStatus
}

/**
 * 完整一個月結算，依 GD §2 步驟 1–9。判定順序依 GD §8.1 QA A-2（破產優先）：先破產 → 再勝利 → 再回合上限。
 * 破產時不再做勝利檢查（見 A-2：設計已確認破產優先）。
 */
export function settle(input: SettleInput): SettleResult {
  const maxTurns = input.maxTurns ?? SPEC.maxTurns
  const pr = boardPassive(input.board, { cycle: input.cycle, digitalPct: input.digitalPct })
  const baseline = baselinePassive(input.board, { digitalPct: input.digitalPct })
  const expenses = monthlyExpenses({
    itemsTotal: input.expenseItemsTotal,
    delta: input.expenseDelta,
    board: input.board,
    floor: input.expenseFloor,
  })
  const interest = totalInterest(input.loans)
  const totalExpense = totalExpenseOf(expenses, interest)
  const cashBeforeEmergency =
    input.cash + input.salary + pr.passive - totalExpense + input.eventCash + (input.payout ?? 0)

  const debt = sumOf(input.loans.map((l) => l.principal))
  const limit = creditLimit(input.salary, input.lastSettledPassive)
  const bankrupt = isBankrupt({ cash: cashBeforeEmergency, totalDebt: debt, creditLimit: limit })
  const emergencyLoan = bankrupt ? 0 : emergencyLoanNeeded(cashBeforeEmergency)
  const cashAfter = cashBeforeEmergency + emergencyLoan

  let status: OracleStatus = { kind: 'playing' }
  let winConditionMet = false
  let winStreak = 0
  if (bankrupt) {
    status = { kind: 'lost', reason: 'bankrupt' }
  } else {
    const w = winCheck({ streakBefore: input.winStreak, baselinePassive: baseline, totalExpense })
    winConditionMet = w.met
    winStreak = w.streak
    if (w.won) status = { kind: 'won' }
    else if (input.turn >= maxTurns) status = { kind: 'lost', reason: 'timeout' }
  }
  return {
    base: pr.base,
    mult: pr.mult,
    passive: pr.passive,
    baselinePassive: baseline,
    expenses,
    interest,
    totalExpense,
    monthlyNet: monthlyNet(input.salary, pr.passive, totalExpense),
    cashBeforeEmergency,
    emergencyLoan,
    cashAfter,
    bankrupt,
    winConditionMet,
    winStreak,
    status,
  }
}
