/**
 * Global constants — copied from docs/BALANCE.md §2 (designer owns the numbers).
 * Money = integer 元. Rates in bp, factors in % / ‰ as named.
 */
import type { GameConfig } from '../types.ts'

export const CONFIG_VERSION = 'sprint1-rebalance-2026-12-05'

export const CONSTANTS: Omit<GameConfig, 'version' | 'professions' | 'cards' | 'events'> = {
  maxTurns: 24,
  winStreakRequired: 2,
  boardSlots: 5,
  marketOffers: 3,
  rerollBaseCost: 200,
  rerollStepCost: 200,
  creditLimit: { salaryMultiple: 1, passiveMultiple: 2 },
  assetLoanRateBp: 50,
  personalLoan: { step: 1000, rateBp: 150 },
  emergencyLoan: { step: 1000, rateBp: 800 },
  sellBasePct: 75,
  expenseFloorPct: 60,
  cycles: {
    stable: { buyPct: 100, sellPct: 100 },
    boom: { buyPct: 110, sellPct: 110 },
    recession: { buyPct: 85, sellPct: 80 },
  },
  cycleTransition: {
    fromStable: { stable: 60, boom: 20, recession: 20 },
    minMonths: 2,
    returnToStablePct: 50,
  },
  tierWeights: [
    { fromTurn: 1, toTurn: 8, weights: [70, 30, 0] },
    { fromTurn: 9, toTurn: 16, weights: [35, 50, 15] },
    { fromTurn: 17, toTurn: 24, weights: [15, 50, 35] },
  ],
  firstMonthMarket: ['F2', 'B5', 'M1'],
  eventsFromTurn: 2,
}
