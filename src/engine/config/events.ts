import type { EventCardDef } from '../types.ts'

/** docs/BALANCE.md §4 — 12 market events (from month 2). Integer 元. */
export const EVENTS: EventCardDef[] = [
  { id: 'E01', name: '年終獎金', type: 'luck', weight: 1, effects: [{ type: 'cashSalaryMultiple', times: 1 }] },
  { id: 'E02', name: '加薪', type: 'luck', weight: 2, effects: [{ type: 'salaryRaise', pct: 5, roundTo: 10 }] },
  { id: 'E03', name: '進修補助', type: 'luck', weight: 2, effects: [{ type: 'cash', amount: 500 }] },
  { id: 'E04', name: '朋友婚禮', type: 'mishap', weight: 3, effects: [{ type: 'cash', amount: -500 }] },
  { id: 'E05', name: '看牙醫', type: 'mishap', weight: 3, effects: [{ type: 'cash', amount: -600 }] },
  { id: 'E06', name: '機車被偷', type: 'mishap', weight: 2, effects: [{ type: 'loseCardElseCash', cardId: 'F1', amount: -800 }] },
  { id: 'E07', name: '屋頂漏水', type: 'mishap', weight: 2, condition: { type: 'hasTag', tag: 'property' }, effects: [{ type: 'cashPerTag', tag: 'property', amount: -300 }] },
  { id: 'E08', name: '客訴風波', type: 'mishap', weight: 2, condition: { type: 'hasTag', tag: 'physical' }, effects: [{ type: 'cash', amount: -400 }] },
  {
    id: 'E09', name: '房東漲租', type: 'choice', weight: 2,
    options: [
      { id: 'A', label: '接受漲租（支出 +150）', effects: [{ type: 'expensePermanent', amount: 150 }] },
      { id: 'B', label: '搬家（現金 −1,200）', effects: [{ type: 'cash', amount: -1200 }] },
    ],
  },
  {
    id: 'E10', name: '迷因幣熱潮', type: 'choice', weight: 1, condition: { type: 'minCash', amount: 1000 },
    options: [
      { id: 'A', label: '投入 1,000', effects: [{ type: 'gamble', cost: 1000, payouts: [0, 500, 2000, 3000] }] },
      { id: 'B', label: '不投', effects: [] },
    ],
  },
  {
    id: 'E11', name: '老家車庫', type: 'choice', weight: 1,
    options: [
      { id: 'A', label: '接手車庫', effects: [{ type: 'gainCard', cardId: 'G1' }] },
      { id: 'B', label: '拒絕', effects: [] },
    ],
  },
  { id: 'E12', name: '稅務提醒', type: 'mishap', weight: 1, condition: { type: 'minPassive', amount: 2000 }, effects: [{ type: 'passiveTax', pct: 10 }] },
]
