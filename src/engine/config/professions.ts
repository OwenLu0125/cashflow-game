import type { ProfessionDef } from '../types.ts'

/** docs/BALANCE.md §1. Integer 元, monthly. */
export const PROFESSIONS: ProfessionDef[] = [
  {
    id: 'nurse',
    name: '護理師',
    salary: 4000,
    expenses: [
      { id: 'rent', label: '房租', amount: 1000 },
      { id: 'living', label: '生活', amount: 1400 },
      { id: 'scooter_loan', label: '機車貸', amount: 200 },
    ],
    startingCash: 3000,
    digitalCashflowPct: 100,
  },
  {
    id: 'rider',
    name: '外送騎士',
    salary: 2600,
    expenses: [
      { id: 'rent', label: '房租', amount: 700 },
      { id: 'living', label: '生活', amount: 1100 },
    ],
    startingCash: 1000,
    digitalCashflowPct: 100,
  },
  {
    id: 'engineer',
    name: '工程師',
    salary: 5600,
    expenses: [
      { id: 'rent', label: '房租', amount: 1500 },
      { id: 'living', label: '生活', amount: 1300 },
      { id: 'student_loan', label: '學貸', amount: 600 },
    ],
    startingCash: 3000,
    /** 「數位」卡現金流 +25 %（floor）. */
    digitalCashflowPct: 125,
  },
]
