import type { OpportunityCardDef } from '../types.ts'

/** docs/BALANCE.md §3 — 20 opportunity cards (+ E11's 老家車庫, tier 0). Integer 元. */
export const CARDS: OpportunityCardDef[] = [
  { id: 'H1', name: '頂樓加蓋套房', tag: 'property', tier: 1, price: 6000, downPaymentPct: 20, cashflow: 480 },
  { id: 'H3', name: '停車位', tag: 'property', tier: 1, price: 4000, downPaymentPct: 25, cashflow: 300, cycleCashflow: { boom: 1500 } },
  { id: 'H2', name: '老公寓兩房', tag: 'property', tier: 2, price: 15000, downPaymentPct: 20, cashflow: 1260 },
  { id: 'H5', name: '包租聯盟', tag: 'property', tier: 2, price: 12000, downPaymentPct: 20, cashflow: 720, synergy: { tag: 'property', amount: 140 } },
  { id: 'H4', name: '學區三房', tag: 'property', tier: 3, price: 32000, downPaymentPct: 20, cashflow: 2790 },
  { id: 'M1', name: '指數基金', tag: 'market', tier: 1, price: 3000, downPaymentPct: 100, cashflow: 140, multAdd: 100 },
  { id: 'M2', name: '高股息股', tag: 'market', tier: 1, price: 5000, downPaymentPct: 100, cashflow: 590, cycleCashflow: { recession: 500 } },
  { id: 'M5', name: '公債', tag: 'market', tier: 1, price: 5000, downPaymentPct: 100, cashflow: 450, ignoresCycle: true },
  { id: 'M4', name: '再投資計畫', tag: 'market', tier: 2, price: 8000, downPaymentPct: 100, cashflow: 0, multTimes: 1200 },
  { id: 'B1', name: '夜市雞排攤', tag: 'physical', tier: 1, price: 2500, downPaymentPct: 100, cashflow: 360 },
  { id: 'B5', name: '自動販賣機', tag: 'physical', tier: 1, price: 2000, downPaymentPct: 100, cashflow: 230, synergy: { tag: 'physical', amount: 50 } },
  { id: 'B2', name: '自助洗衣店', tag: 'physical', tier: 2, price: 9000, downPaymentPct: 100, cashflow: 1200 },
  { id: 'B3', name: '手搖飲加盟', tag: 'physical', tier: 2, price: 16000, downPaymentPct: 50, cashflow: 2300 },
  { id: 'B7', name: '連鎖品牌授權', tag: 'physical', tier: 3, price: 45000, downPaymentPct: 30, cashflow: 4120 },
  { id: 'D1', name: '個人部落格', tag: 'digital', tier: 1, price: 1200, downPaymentPct: 100, cashflow: 140, synergy: { tag: 'digital', amount: 70 } },
  { id: 'D2', name: '線上課程', tag: 'digital', tier: 1, price: 4000, downPaymentPct: 100, cashflow: 520 },
  { id: 'D3', name: 'SaaS 小工具', tag: 'digital', tier: 2, price: 10000, downPaymentPct: 100, cashflow: 840 },
  { id: 'F1', name: '二手機車', tag: 'frugal', tier: 1, price: 800, downPaymentPct: 100, cashflow: 0, expenseReduction: 120, unique: true },
  { id: 'F2', name: '自炊計畫', tag: 'frugal', tier: 1, price: 400, downPaymentPct: 100, cashflow: 0, expenseReduction: 80, unique: true },
  { id: 'F3', name: '太陽能板', tag: 'frugal', tier: 2, price: 5000, downPaymentPct: 100, cashflow: 0, expenseReduction: 150, multAdd: 50, unique: true },
  // Event-only card (E11). Not in the market.
  { id: 'G1', name: '老家車庫', tag: 'property', tier: 0, price: 2000, downPaymentPct: 100, cashflow: 180 },
]
