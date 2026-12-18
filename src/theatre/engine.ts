import { breakfast } from './breakfast'
import { delivery } from './delivery'
import { music } from './music'

export const ids = ['dawn', 'relay', 'echo'] as const
export type Id = (typeof ids)[number]
export const shows = {
  dawn: {
    title: '今天不開店',
    episode: '01',
    place: '萬華',
    time: '04:17',
    hook: '我媽賣了二十年蛋餅，沒休過一天。',
    question: '如果明天不開店，還能有收入嗎？',
    accent: '#ffbf59',
    unit: '天',
    target: 1200,
    goal: '讓媽媽安心休息，每天照樣淨賺 1,200 元。',
  },
  relay: {
    title: '最後一公里',
    episode: '02',
    place: '信義',
    time: '21:46',
    hook: '這條巷子，今晚我已經騎了六趟。',
    question: '如果六張單，能排成一條路呢？',
    accent: '#55eadc',
    unit: '晚',
    target: 1000,
    goal: '不靠自己跑單，讓車隊每晚分給你 1,000 元。',
  },
  echo: {
    title: '副歌八秒',
    episode: '03',
    place: '北投',
    time: '17:32',
    hook: '便利商店裡，響起了我寫的那段副歌。',
    question: '這八秒，到底值多少錢？',
    accent: '#ff9fb7',
    unit: '月',
    target: 12000,
    goal: '靠授權付房租，每月版稅達到 12,000 元。',
  },
}
export const money = (n: number) => '$' + n.toLocaleString('en-US')
export const signed = (n: number) => (n < 0 ? '−' : '+') + money(Math.abs(n))

// Store only the player's decisions. Every receipt, including the alternate
// timeline at the end, uses the same rules as a new run.
export type State = {
  vacation?: boolean
  cash: number
  earned: number
  periods: number
  presses: number
  clients: number
  price: number
  rent: number
  shops: number
  riders: number
  batch: number
  fee: number
  share: number
  song: number
  spots: number
  plays: number
  rate: number
  masters: number
}
export type Choice = {
  label: string
  detail: string
  once: number
  change?: Partial<State>
  time?: number
  result: string
}
export type Scene = {
  title: string
  location: string
  image: number
  text: string
  choices: Choice[]
}
export type Ending = { title: string; text: string; image: number }
export type Rules = {
  start: number
  pivot: number
  income: (s: State) => number
  metrics: (s: State) => [string, string][]
  formula: (s: State) => string
  scene: (s: State, turn: number) => Scene | undefined
  end: (s: State) => Ending
}
export const games: Record<Id, Rules> = { dawn: breakfast, relay: delivery, echo: music }
export function initial(id: Id): State {
  return {
    cash: games[id].start,
    earned: 0,
    periods: 0,
    presses: 0,
    clients: 0,
    price: 200,
    rent: 0,
    shops: 0,
    riders: 0,
    batch: 2,
    fee: 12,
    share: 100,
    song: 0,
    spots: 0,
    plays: 0,
    rate: 2,
    masters: 0,
  }
}
export function settle(id: Id, s: State, c: Choice) {
  const next = { ...s, ...c.change }
  const time = c.time ?? 0
  const payout = games[id].income(next) * time
  return { ...next, cash: s.cash + c.once + payout, earned: s.earned + payout, periods: s.periods + time }
}
export type Entry = { scene: Scene; choice: Choice; state: State; payout: number }
export function play(id: Id, path: number[]) {
  let state = initial(id)
  const log: Entry[] = []
  const rules = games[id]
  for (const i of path) {
    const scene = rules.scene(state, log.length)
    const choice = scene?.choices[i]
    if (!scene || !choice || state.cash + choice.once < 0) break
    const next = settle(id, state, choice)
    log.push({ scene, choice, state: next, payout: next.earned - state.earned })
    state = next
  }
  return { state, log, scene: rules.scene(state, log.length) }
}
export function compare(id: Id, path: number[]) {
  const pivot = games[id].pivot
  const other = path.slice()
  other[pivot] = path[pivot] === 0 ? 1 : 0
  const result = play(id, other)
  const length = result.log.length
  if (length <= pivot) return
  return {
    length,
    choice: result.log[pivot].choice.label,
    cash: result.state.cash,
    income: games[id].income(result.state),
  }
}
