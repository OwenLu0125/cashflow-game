import { major } from '../money.ts'
import type { Profession } from '../types.ts'

/**
 * Starting professions. PLACEHOLDER numbers, monthly, written in major units
 * via `major()` so a design table copies straight in.
 *
 * | id       | salary | living | cash  | starting loans            |
 * |----------|--------|--------|-------|---------------------------|
 * | teacher  | 3300   | 2000   | 1500  | student 12000 @ 50 bps    |
 * | engineer | 5000   | 3000   | 3000  | car 15000 @ 60 bps        |
 * | nurse    | 3800   | 2300   | 2000  | student 8000 @ 50 bps     |
 */
export const PROFESSIONS: Profession[] = [
  {
    id: 'teacher',
    name: '教師',
    salary: major(3300),
    livingExpenses: major(2000),
    startingCash: major(1500),
    startingLoans: [{ name: '學貸', principal: major(12000), monthlyRateBps: 50 }],
  },
  {
    id: 'engineer',
    name: '工程師',
    salary: major(5000),
    livingExpenses: major(3000),
    startingCash: major(3000),
    startingLoans: [{ name: '車貸', principal: major(15000), monthlyRateBps: 60 }],
  },
  {
    id: 'nurse',
    name: '護理師',
    salary: major(3800),
    livingExpenses: major(2300),
    startingCash: major(2000),
    startingLoans: [{ name: '學貸', principal: major(8000), monthlyRateBps: 50 }],
  },
]
