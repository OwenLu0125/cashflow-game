import { major } from '../money.ts'
import type { AssetTemplate, EventCard, OpportunityCard } from '../types.ts'

/**
 * Card decks. ALL NUMBERS PLACEHOLDER (major units via `major()`).
 * Draws are weighted, with replacement, from the seeded RNG.
 * Event `options[0]` is the default (passive) choice.
 * Rule: no event grants passive income — only assets do (so "end turn only"
 * play can never win).
 */

const asset = (t: AssetTemplate): AssetTemplate => t

export const EVENT_CARDS: EventCard[] = [
  {
    id: 'ev_quiet',
    kind: 'event',
    title: '平靜的一個月',
    description: '沒有特別的事發生。',
    weight: 3,
    options: [{ id: 'ok', label: '好', effects: [] }],
  },
  {
    id: 'ev_car_repair',
    kind: 'event',
    title: '機車大修',
    description: '修車要花一筆錢。',
    weight: 2,
    options: [
      { id: 'pay', label: '付現', effects: [{ type: 'cash', amount: -major(800) }] },
      {
        id: 'finance',
        label: '借錢付',
        effects: [
          { type: 'cash', amount: -major(800) },
          { type: 'bankLoan', amount: major(1000) },
        ],
      },
    ],
  },
  {
    id: 'ev_medical',
    kind: 'event',
    title: '醫療支出',
    description: '突如其來的醫療費用。',
    weight: 1,
    options: [
      { id: 'pay', label: '付現', effects: [{ type: 'cash', amount: -major(1500) }] },
      {
        id: 'finance',
        label: '借錢付',
        effects: [
          { type: 'cash', amount: -major(1500) },
          { type: 'bankLoan', amount: major(2000) },
        ],
      },
    ],
  },
  {
    id: 'ev_baby',
    kind: 'event',
    title: '新成員報到',
    description: '家裡多了一位小寶貝，每月支出增加。',
    weight: 1,
    options: [{ id: 'ok', label: '恭喜', effects: [{ type: 'expenseChange', amount: major(300) }] }],
  },
  {
    id: 'ev_bonus',
    kind: 'event',
    title: '績效獎金',
    description: '公司發了一筆獎金。',
    weight: 2,
    options: [{ id: 'ok', label: '收下', effects: [{ type: 'cash', amount: major(1000) }] }],
  },
  {
    id: 'ev_new_car',
    kind: 'event',
    title: '朋友推坑換新車',
    description: '換車很爽，但每月支出會增加。',
    weight: 2,
    options: [
      { id: 'skip', label: '先不要', effects: [] },
      { id: 'buy', label: '換！', effects: [{ type: 'expenseChange', amount: major(250) }] },
    ],
  },
  {
    id: 'ev_course',
    kind: 'event',
    title: '進修課程',
    description: '花錢上課，之後加薪。',
    weight: 2,
    options: [
      { id: 'skip', label: '不上', effects: [] },
      {
        id: 'enroll',
        label: '報名',
        effects: [
          { type: 'cash', amount: -major(1500) },
          { type: 'salaryChange', amount: major(200) },
        ],
      },
    ],
  },
  {
    id: 'ev_inflation',
    kind: 'event',
    title: '物價上漲',
    description: '生活開銷變貴了。',
    weight: 2,
    options: [{ id: 'ok', label: '唉', effects: [{ type: 'expenseChange', amount: major(100) }] }],
  },
  {
    id: 'ev_tax_refund',
    kind: 'event',
    title: '退稅',
    description: '收到退稅。',
    weight: 1,
    options: [{ id: 'ok', label: '收下', effects: [{ type: 'cash', amount: major(500) }] }],
  },
]

export const OPPORTUNITY_CARDS: OpportunityCard[] = [
  {
    id: 'op_dividend_stock',
    kind: 'opportunity',
    title: '高股息股票',
    description: '穩定但報酬低。',
    weight: 2,
    offer: {
      type: 'buyAsset',
      asset: asset({
        id: 'dividend_stock', kind: 'stock', name: '高股息股票',
        price: major(2000), downPayment: major(2000), monthlyIncome: major(15), mortgageRateBps: 0,
      }),
    },
  },
  {
    id: 'op_online_shop',
    kind: 'opportunity',
    title: '網拍副業',
    description: '小本生意，全額現金。',
    weight: 2,
    offer: {
      type: 'buyAsset',
      asset: asset({
        id: 'online_shop', kind: 'business', name: '網拍副業',
        price: major(3000), downPayment: major(3000), monthlyIncome: major(220), mortgageRateBps: 0,
      }),
    },
  },
  {
    id: 'op_vending',
    kind: 'opportunity',
    title: '自動販賣機',
    description: '小額現金流。',
    weight: 2,
    offer: {
      type: 'buyAsset',
      asset: asset({
        id: 'vending', kind: 'business', name: '自動販賣機',
        price: major(5000), downPayment: major(5000), monthlyIncome: major(300), mortgageRateBps: 0,
      }),
    },
  },
  {
    id: 'op_studio',
    kind: 'opportunity',
    title: '套房出租',
    description: '一成首付，其餘房貸。',
    weight: 3,
    offer: {
      type: 'buyAsset',
      asset: asset({
        id: 'studio', kind: 'real_estate', name: '出租套房',
        price: major(40000), downPayment: major(4000), monthlyIncome: major(420), mortgageRateBps: 50,
      }),
    },
  },
  {
    id: 'op_condo',
    kind: 'opportunity',
    title: '兩房公寓',
    description: '一成首付，其餘房貸。',
    weight: 2,
    offer: {
      type: 'buyAsset',
      asset: asset({
        id: 'condo', kind: 'real_estate', name: '兩房公寓',
        price: major(80000), downPayment: major(8000), monthlyIncome: major(820), mortgageRateBps: 50,
      }),
    },
  },
  {
    id: 'op_duplex',
    kind: 'opportunity',
    title: '雙併住宅',
    description: '大案子，首付高。',
    weight: 1,
    offer: {
      type: 'buyAsset',
      asset: asset({
        id: 'duplex', kind: 'real_estate', name: '雙併住宅',
        price: major(150000), downPayment: major(15000), monthlyIncome: major(1550), mortgageRateBps: 50,
      }),
    },
  },
  {
    id: 'op_franchise',
    kind: 'opportunity',
    title: '飲料店加盟',
    description: '首付高，現金流強。',
    weight: 1,
    offer: {
      type: 'buyAsset',
      asset: asset({
        id: 'franchise', kind: 'business', name: '飲料店加盟',
        price: major(30000), downPayment: major(12000), monthlyIncome: major(850), mortgageRateBps: 80,
      }),
    },
  },
  {
    id: 'op_bad_bnb',
    kind: 'opportunity',
    title: '觀光區民宿',
    description: '看起來便宜，但空置率高。',
    weight: 1,
    offer: {
      type: 'buyAsset',
      asset: asset({
        id: 'bad_bnb', kind: 'real_estate', name: '觀光區民宿',
        price: major(60000), downPayment: major(6000), monthlyIncome: major(300), mortgageRateBps: 50,
      }),
    },
  },
  {
    id: 'op_property_buyer',
    kind: 'opportunity',
    title: '房地產買家',
    description: '有人想用購價 130% 收購你的一間房產。',
    weight: 2,
    offer: { type: 'buyer', assetKind: 'real_estate', priceBps: 13000 },
  },
  {
    id: 'op_business_buyer',
    kind: 'opportunity',
    title: '事業收購',
    description: '有人想用購價 150% 收購你的一個事業。',
    weight: 1,
    offer: { type: 'buyer', assetKind: 'business', priceBps: 15000 },
  },
  {
    id: 'op_nothing',
    kind: 'opportunity',
    title: '沒有好機會',
    description: '這個月市場平淡。',
    weight: 2,
    offer: { type: 'none' },
  },
]
