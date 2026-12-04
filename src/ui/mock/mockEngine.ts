/**
 * ⚠️ TEMPORARY MOCK ENGINE — NOT THE REAL GAME RULES.
 *
 * A small, deterministic stand-in for 引擎 Agent's `src/engine` so the UI can be
 * built and play-tested before the real engine lands. Numbers here are
 * placeholders, not balance. Swap: change `src/ui/game/engine.ts` only.
 *
 * Shape mirrors the agreed engine API: createGame(seed, config) / step(state, action) / selectors.
 * Pure functions, no DOM, no mutation of the input state, JSON-serialisable state.
 */
import type {
  Asset,
  Card,
  CardOffer,
  Career,
  GameAction,
  GameConfig,
  GameState,
  Liability,
  LogEntry,
  Money,
  Player,
} from '../game/types.ts'

const $ = (dollars: number): Money => Math.round(dollars * 100)

export const LOAN_STEP: Money = $(1000)
export const LOAN_CAP: Money = $(20000)
/** Bank loan monthly payment, in percent of balance. */
const LOAN_RATE_PCT = 10
const WIN_STREAK = 2
const DEFAULT_MAX_TURNS = 24

// ───────────────────────────── careers ─────────────────────────────

export const CAREERS: Career[] = [
  {
    id: 'teacher',
    name: 'Teacher',
    tagline: 'Steady paycheck, modest bills. A patient start.',
    salary: $(3300),
    startingCash: $(2500),
    expenses: [
      { id: 'tax', label: 'Taxes', amount: $(560) },
      { id: 'living', label: 'Living costs', amount: $(900) },
    ],
    liabilities: [
      { id: 'home', name: 'Home mortgage', balance: $(52000), monthlyPayment: $(500), kind: 'mortgage' },
      { id: 'car', name: 'Car loan', balance: $(6000), monthlyPayment: $(120), kind: 'consumer' },
      { id: 'card', name: 'Credit card', balance: $(2000), monthlyPayment: $(60), kind: 'consumer' },
    ],
  },
  {
    id: 'engineer',
    name: 'Engineer',
    tagline: 'Big salary, bigger lifestyle. High stakes, high ceiling.',
    salary: $(6800),
    startingCash: $(4000),
    expenses: [
      { id: 'tax', label: 'Taxes', amount: $(1450) },
      { id: 'living', label: 'Living costs', amount: $(1600) },
    ],
    liabilities: [
      { id: 'home', name: 'Home mortgage', balance: $(140000), monthlyPayment: $(1150), kind: 'mortgage' },
      { id: 'car', name: 'Car loan', balance: $(14000), monthlyPayment: $(300), kind: 'consumer' },
      { id: 'school', name: 'Student loan', balance: $(30000), monthlyPayment: $(220), kind: 'consumer' },
      { id: 'card', name: 'Credit card', balance: $(4000), monthlyPayment: $(120), kind: 'consumer' },
    ],
  },
  {
    id: 'chef',
    name: 'Line Cook',
    tagline: 'Thin margins, low bills. Every deal matters.',
    salary: $(2600),
    startingCash: $(1800),
    expenses: [
      { id: 'tax', label: 'Taxes', amount: $(380) },
      { id: 'rent', label: 'Rent', amount: $(700) },
      { id: 'living', label: 'Living costs', amount: $(800) },
    ],
    liabilities: [
      { id: 'car', name: 'Car loan', balance: $(3000), monthlyPayment: $(90), kind: 'consumer' },
      { id: 'card', name: 'Credit card', balance: $(1500), monthlyPayment: $(50), kind: 'consumer' },
    ],
  },
]

// ───────────────────────────── decks ─────────────────────────────

type Template = Omit<Card, 'id'>

const OPPORTUNITIES: Template[] = [
  {
    deck: 'opportunity', title: 'Duplex on Maple St', art: 'house',
    flavor: 'Two units, one leaky roof. Tenants already in place.',
    effect: { type: 'buy-asset', downPayment: $(6000), asset: { name: 'Maple St duplex', kind: 'realestate', monthlyIncome: $(1400) }, debt: { balance: $(54000), monthlyPayment: $(1050) } },
  },
  {
    deck: 'opportunity', title: 'Studio Condo', art: 'house',
    flavor: 'Tiny, central, always rented.',
    effect: { type: 'buy-asset', downPayment: $(3000), asset: { name: 'Studio condo', kind: 'realestate', monthlyIncome: $(800) }, debt: { balance: $(27000), monthlyPayment: $(590) } },
  },
  {
    deck: 'opportunity', title: 'Corner Laundromat', art: 'shop',
    flavor: 'Owner is retiring. Cash only, no debt.',
    effect: { type: 'buy-asset', downPayment: $(9000), asset: { name: 'Laundromat', kind: 'business', monthlyIncome: $(900) } },
  },
  {
    deck: 'opportunity', title: 'Coffee Cart', art: 'coffee',
    flavor: 'Parked outside the busiest station in town.',
    effect: { type: 'buy-asset', downPayment: $(2500), asset: { name: 'Coffee cart', kind: 'business', monthlyIncome: $(320) } },
  },
  {
    deck: 'opportunity', title: 'Vending Route', art: 'shop',
    flavor: 'Twelve machines, one weekend a month.',
    effect: { type: 'buy-asset', downPayment: $(1200), asset: { name: 'Vending route', kind: 'business', monthlyIncome: $(150) } },
  },
  {
    deck: 'opportunity', title: 'Moonshot Tech Stock', art: 'rocket',
    flavor: 'Pays almost nothing. Might triple in a rally.',
    effect: { type: 'buy-asset', downPayment: $(2000), asset: { name: 'Moonshot shares', kind: 'stock', monthlyIncome: $(20) } },
  },
  {
    deck: 'opportunity', title: 'Online Store', art: 'laptop',
    flavor: 'Niche products, financed inventory.',
    effect: { type: 'buy-asset', downPayment: $(4000), asset: { name: 'Online store', kind: 'business', monthlyIncome: $(450) }, debt: { balance: $(4000), monthlyPayment: $(110) } },
  },
  {
    deck: 'opportunity', title: 'Fourplex Downtown', art: 'house',
    flavor: 'Big down payment, big rent roll.',
    effect: { type: 'buy-asset', downPayment: $(15000), asset: { name: 'Downtown fourplex', kind: 'realestate', monthlyIncome: $(3200) }, debt: { balance: $(140000), monthlyPayment: $(2300) } },
  },
  {
    deck: 'opportunity', title: 'Night Course', art: 'gift',
    flavor: 'Pay now, earn a better salary forever.',
    effect: { type: 'raise', cost: $(1500), salaryDelta: $(350) },
  },
]

const MARKETS: Template[] = [
  { deck: 'market', title: 'Housing Boom', art: 'chart', flavor: 'A buyer wants property, any property.', effect: { type: 'sell-asset', kind: 'realestate', pricePct: 160 } },
  { deck: 'market', title: 'Tech Rally', art: 'rocket', flavor: 'Speculative stocks are flying.', effect: { type: 'sell-asset', kind: 'stock', pricePct: 300 } },
  { deck: 'market', title: 'Business Buyer', art: 'shop', flavor: 'A chain wants to buy out a small business.', effect: { type: 'sell-asset', kind: 'business', pricePct: 180 } },
  { deck: 'market', title: 'Panic Sale', art: 'storm', flavor: 'Prices dipped. Selling now locks in a loss.', effect: { type: 'sell-asset', kind: 'realestate', pricePct: 85 } },
]

const LIFE: { title: string; flavor: string; art: Card['art']; amount: Money }[] = [
  { title: 'Car Breaks Down', flavor: 'The transmission picked a bad week.', art: 'car', amount: $(900) },
  { title: 'Dentist Visit', flavor: 'Two crowns. No insurance.', art: 'tooth', amount: $(1200) },
  { title: 'Laptop Died', flavor: 'You need it for work tomorrow.', art: 'laptop', amount: $(1500) },
  { title: 'Wedding Season', flavor: 'Three invitations, three gifts.', art: 'gift', amount: $(600) },
  { title: 'Storm Damage', flavor: 'A tree met your window.', art: 'storm', amount: $(2000) },
]

// ───────────────────────────── rng ─────────────────────────────

/** mulberry32 step: returns [value in [0,1), nextState]. */
function rand(s: number): [number, number] {
  const next = (s + 0x6d2b79f5) | 0
  let t = next
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next]
}

function pickDistinct<T>(items: T[], n: number, s: number): [T[], number] {
  const pool = [...items]
  const out: T[] = []
  let state = s
  while (out.length < n && pool.length) {
    const [r, ns] = rand(state)
    state = ns
    out.push(pool.splice(Math.floor(r * pool.length), 1)[0])
  }
  return [out, state]
}

// ───────────────────────────── selectors ─────────────────────────────

export const selectPassiveIncome = (s: GameState): Money => s.player.assets.reduce((a, x) => a + x.monthlyIncome, 0)
export const selectLivingExpenses = (s: GameState): Money => s.player.expenses.reduce((a, x) => a + x.amount, 0)
export const selectLiabilityPayments = (s: GameState): Money => s.player.liabilities.reduce((a, x) => a + x.monthlyPayment, 0)
export const selectTotalExpenses = (s: GameState): Money => selectLivingExpenses(s) + selectLiabilityPayments(s)
export const selectTotalIncome = (s: GameState): Money => s.player.salary + selectPassiveIncome(s)
export const selectMonthlyCashflow = (s: GameState): Money => selectTotalIncome(s) - selectTotalExpenses(s)
/** Passive / expenses in basis points (10000 = free). Capped at 10000. */
export const selectFreedomProgressBp = (s: GameState): number => {
  const exp = selectTotalExpenses(s)
  if (exp <= 0) return 10000
  return Math.min(10000, Math.floor((selectPassiveIncome(s) * 10000) / exp))
}
export const selectCurrentMonth = (s: GameState): number => Math.min(s.turn + 1, s.maxTurns)
export const selectBankLoan = (s: GameState): Money => s.player.liabilities.find((l) => l.kind === 'bank-loan')?.balance ?? 0
export const selectLoanHeadroom = (s: GameState): Money => LOAN_CAP - selectBankLoan(s)
export const selectWinStreakTarget = (): number => WIN_STREAK
export const selectNetWorth = (s: GameState): Money => {
  const assetValue = s.player.assets.reduce((a, x) => {
    const debt = s.player.liabilities.find((l) => l.id === x.liabilityId)?.balance ?? 0
    return a + x.costBasis + debt
  }, 0)
  return s.player.cash + assetValue - s.player.liabilities.reduce((a, l) => a + l.balance, 0)
}

/** Which actions are legal right now — the UI must hide or disable everything else. */
export function selectCanDispatch(s: GameState, a: GameAction): boolean {
  if (s.phase !== 'rat-race') return false
  switch (a.type) {
    case 'roll':
      return s.stage === 'roll'
    case 'choose':
      return s.stage === 'choose' && s.hand.some((o) => o.card.id === a.cardId && o.available)
    case 'pass':
      return s.stage === 'choose' && s.hand.every((o) => o.card.deck !== 'life')
    case 'endMonth':
      return s.stage === 'resolve'
    case 'takeLoan':
      return a.amount > 0 && a.amount % LOAN_STEP === 0 && a.amount <= selectLoanHeadroom(s)
    case 'repayLoan':
      return a.amount > 0 && a.amount <= selectBankLoan(s) && a.amount <= s.player.cash
  }
}

// ───────────────────────────── helpers ─────────────────────────────

function findSellTarget(p: Player, kind: Asset['kind']): Asset | undefined {
  return p.assets.find((x) => x.kind === kind)
}

function salePrice(p: Player, asset: Asset, pct: number): { gross: Money; debt: Money } {
  const debt = p.liabilities.find((l) => l.id === asset.liabilityId)?.balance ?? 0
  return { gross: Math.round(((asset.costBasis + debt) * pct) / 100), debt }
}

function makeOffer(p: Player, card: Card): CardOffer {
  const e = card.effect
  const none = { cashDelta: 0, passiveDelta: 0, expenseDelta: 0, cashflowDelta: 0 }
  switch (e.type) {
    case 'buy-asset': {
      const expenseDelta = e.debt?.monthlyPayment ?? 0
      const ok = p.cash >= e.downPayment
      return {
        card,
        available: ok,
        unavailableReason: ok ? undefined : 'Not enough cash — take a loan?',
        preview: { cashDelta: -e.downPayment, passiveDelta: e.asset.monthlyIncome, expenseDelta, cashflowDelta: e.asset.monthlyIncome - expenseDelta },
      }
    }
    case 'sell-asset': {
      const target = findSellTarget(p, e.kind)
      if (!target) return { card, available: false, unavailableReason: `You own no ${e.kind === 'realestate' ? 'property' : e.kind}`, preview: none }
      const { gross, debt } = salePrice(p, target, e.pricePct)
      const pay = p.liabilities.find((l) => l.id === target.liabilityId)?.monthlyPayment ?? 0
      return {
        card,
        available: true,
        preview: { cashDelta: gross - debt, passiveDelta: -target.monthlyIncome, expenseDelta: -pay, cashflowDelta: -target.monthlyIncome + pay },
      }
    }
    case 'pay': {
      const ok = p.cash >= e.amount
      return { card, available: ok, unavailableReason: ok ? undefined : 'Not enough cash — use credit', preview: { ...none, cashDelta: -e.amount } }
    }
    case 'finance':
      return { card, available: true, preview: { ...none, expenseDelta: e.monthlyPayment, cashflowDelta: -e.monthlyPayment } }
    case 'raise': {
      const ok = p.cash >= e.cost
      return { card, available: ok, unavailableReason: ok ? undefined : 'Not enough cash — take a loan?', preview: { cashDelta: -e.cost, passiveDelta: 0, expenseDelta: 0, cashflowDelta: e.salaryDelta } }
    }
    case 'nothing':
      return { card, available: true, preview: none }
  }
}

function log(s: GameState, tone: LogEntry['tone'], text: string): GameState {
  const entry: LogEntry = { id: s.nextId, month: selectCurrentMonth(s), tone, text }
  return { ...s, nextId: s.nextId + 1, log: [entry, ...s.log].slice(0, 30) }
}

function setBankLoan(p: Player, balance: Money): Player {
  const others = p.liabilities.filter((l) => l.kind !== 'bank-loan')
  if (balance <= 0) return { ...p, liabilities: others }
  const loan: Liability = { id: 'bank-loan', name: 'Bank loan', balance, monthlyPayment: Math.round((balance * LOAN_RATE_PCT) / 100), kind: 'bank-loan' }
  return { ...p, liabilities: [...others, loan] }
}

const fmt = (m: Money) => `$${Math.round(Math.abs(m) / 100).toLocaleString('en-US')}`

/** Re-evaluate availability/previews after cash changes (e.g. loan mid-choice). */
function refreshHand(s: GameState): GameState {
  return { ...s, hand: s.hand.map((o) => makeOffer(s.player, o.card)) }
}

// ───────────────────────────── api ─────────────────────────────

export function createGame(seed: number, config: GameConfig): GameState {
  const career = CAREERS.find((c) => c.id === config.careerId) ?? CAREERS[0]
  const base: GameState = {
    seed,
    rngState: seed | 0,
    turn: 0,
    maxTurns: config.maxTurns ?? DEFAULT_MAX_TURNS,
    phase: 'rat-race',
    stage: 'roll',
    player: {
      careerId: career.id,
      cash: career.startingCash,
      salary: career.salary,
      expenses: career.expenses.map((e) => ({ ...e })),
      assets: [],
      liabilities: career.liabilities.map((l) => ({ ...l })),
    },
    dice: null,
    hand: [],
    freedomStreak: 0,
    lastSettlement: null,
    log: [],
    nextId: 1,
  }
  return log(base, 'neutral', `New run as ${career.name}. Make passive income cover your expenses.`)
}

export function step(s: GameState, a: GameAction): GameState {
  if (!selectCanDispatch(s, a)) return s

  switch (a.type) {
    case 'roll': {
      const [r, s1] = rand(s.rngState)
      const dice = 1 + Math.floor(r * 6)
      let rng = s1
      let cards: Card[]
      if (dice <= 3) {
        const [picked, s2] = pickDistinct(OPPORTUNITIES, 3, rng)
        rng = s2
        cards = picked.map((t, i) => ({ ...t, id: `opp-${s.nextId}-${i}` }))
      } else if (dice <= 5) {
        const [picked, s2] = pickDistinct(MARKETS, 2, rng)
        rng = s2
        cards = picked.map((t, i) => ({ ...t, id: `mkt-${s.nextId}-${i}` }))
      } else {
        const [[ev], s2] = pickDistinct(LIFE, 1, rng)
        rng = s2
        cards = [
          { id: `life-${s.nextId}-pay`, deck: 'life', title: ev.title, art: ev.art, flavor: `${ev.flavor} Pay it off now.`, effect: { type: 'pay', amount: ev.amount } },
          {
            id: `life-${s.nextId}-fin`, deck: 'life', title: `${ev.title} (on credit)`, art: ev.art,
            flavor: 'Keep your cash, carry the debt.',
            effect: { type: 'finance', name: ev.title, balance: Math.round(ev.amount * 1.25), monthlyPayment: Math.round(ev.amount * 0.05) },
          },
        ]
      }
      const deckName = dice <= 3 ? 'Opportunity' : dice <= 5 ? 'Market' : 'Life event'
      const next: GameState = { ...s, rngState: rng, dice, stage: 'choose', nextId: s.nextId + 1, hand: cards.map((c) => makeOffer(s.player, c)) }
      return log(next, dice === 6 ? 'bad' : 'neutral', `Rolled ${dice} — ${deckName}.`)
    }

    case 'pass': {
      return log({ ...s, stage: 'resolve', hand: [] }, 'neutral', 'Passed on the offer.')
    }

    case 'choose': {
      const offer = s.hand.find((o) => o.card.id === a.cardId)!
      const e = offer.card.effect
      let p = s.player
      let tone: LogEntry['tone'] = 'neutral'
      let text = ''
      switch (e.type) {
        case 'buy-asset': {
          const id = `a${s.nextId}`
          let liabilityId: string | undefined
          let liabilities = p.liabilities
          if (e.debt) {
            liabilityId = `l${s.nextId}`
            liabilities = [...liabilities, { id: liabilityId, name: `${e.asset.name} loan`, balance: e.debt.balance, monthlyPayment: e.debt.monthlyPayment, kind: 'asset-debt' }]
          }
          p = { ...p, cash: p.cash - e.downPayment, liabilities, assets: [...p.assets, { ...e.asset, id, liabilityId, costBasis: e.downPayment }] }
          tone = 'good'
          text = `Bought ${e.asset.name} for ${fmt(e.downPayment)}.`
          break
        }
        case 'sell-asset': {
          const target = findSellTarget(p, e.kind)!
          const { gross, debt } = salePrice(p, target, e.pricePct)
          p = {
            ...p,
            cash: p.cash + gross - debt,
            assets: p.assets.filter((x) => x.id !== target.id),
            liabilities: p.liabilities.filter((l) => l.id !== target.liabilityId),
          }
          tone = gross - debt >= target.costBasis ? 'good' : 'bad'
          text = `Sold ${target.name} for ${fmt(gross - debt)} net.`
          break
        }
        case 'pay':
          p = { ...p, cash: p.cash - e.amount }
          tone = 'bad'
          text = `Paid ${fmt(e.amount)} for ${offer.card.title.toLowerCase()}.`
          break
        case 'finance':
          p = { ...p, liabilities: [...p.liabilities, { id: `l${s.nextId}`, name: e.name, balance: e.balance, monthlyPayment: e.monthlyPayment, kind: 'consumer' }] }
          tone = 'bad'
          text = `Put ${e.name.toLowerCase()} on credit (+${fmt(e.monthlyPayment)}/mo).`
          break
        case 'raise':
          p = { ...p, cash: p.cash - e.cost, salary: p.salary + e.salaryDelta }
          tone = 'good'
          text = `Finished ${offer.card.title.toLowerCase()}: salary +${fmt(e.salaryDelta)}/mo.`
          break
        case 'nothing':
          break
      }
      return log({ ...s, player: p, stage: 'resolve', hand: [], nextId: s.nextId + 1 }, tone, text)
    }

    case 'takeLoan': {
      const p = setBankLoan({ ...s.player, cash: s.player.cash + a.amount }, selectBankLoan(s) + a.amount)
      return refreshHand(log({ ...s, player: p }, 'neutral', `Borrowed ${fmt(a.amount)} from the bank.`))
    }

    case 'repayLoan': {
      const p = setBankLoan({ ...s.player, cash: s.player.cash - a.amount }, selectBankLoan(s) - a.amount)
      return refreshHand(log({ ...s, player: p }, 'good', `Repaid ${fmt(a.amount)} of bank loan.`))
    }

    case 'endMonth': {
      const month = selectCurrentMonth(s)
      const passive = selectPassiveIncome(s)
      const expenses = selectTotalExpenses(s)
      const cashflow = s.player.salary + passive - expenses
      const cashBefore = s.player.cash
      let p: Player = { ...s.player, cash: cashBefore + cashflow }
      let forcedLoan = 0
      let phase: GameState['phase'] = 'rat-race'
      if (p.cash < 0) {
        const need = Math.ceil(-p.cash / LOAN_STEP) * LOAN_STEP
        if (need <= LOAN_CAP - selectBankLoan(s)) {
          forcedLoan = need
          p = setBankLoan({ ...p, cash: p.cash + need }, selectBankLoan(s) + need)
        } else {
          phase = 'bankrupt'
        }
      }
      const streak = passive >= expenses ? s.freedomStreak + 1 : 0
      if (phase === 'rat-race' && streak >= WIN_STREAK) phase = 'won'
      const turn = s.turn + 1
      if (phase === 'rat-race' && turn >= s.maxTurns) phase = 'lost'
      let next: GameState = {
        ...s,
        player: p,
        turn,
        phase,
        stage: 'roll',
        dice: null,
        hand: [],
        freedomStreak: streak,
        lastSettlement: { month, salary: s.player.salary, passiveIncome: passive, totalExpenses: expenses, cashflow, cashBefore, cashAfter: p.cash, forcedLoan, freedomStreak: streak },
      }
      next = log(next, cashflow >= 0 ? 'good' : 'bad', `Month ${month} payday: ${cashflow >= 0 ? '+' : '−'}${fmt(cashflow)}.`)
      if (forcedLoan) next = log(next, 'bad', `Cash ran dry — bank forced a ${fmt(forcedLoan)} loan.`)
      if (passive >= expenses && phase === 'rat-race') next = log(next, 'good', `Passive income covers expenses! ${streak}/${WIN_STREAK} months.`)
      if (phase === 'won') next = log(next, 'good', 'You escaped the rat race!')
      if (phase === 'bankrupt') next = log(next, 'bad', 'Bankrupt. The bank said no.')
      if (phase === 'lost') next = log(next, 'bad', 'Out of time. Still in the rat race.')
      return next
    }
  }
}
