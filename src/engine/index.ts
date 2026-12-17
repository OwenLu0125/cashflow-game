/** Public entry for the Cashflow Quest engine. UI imports only from here. */
export type * from './types.ts'
export { createGame, newGame, dispatch, step, createGameStore, SCHEMA_VERSION } from './engine.ts'
export type { GameStore, NewGameOptions } from './engine.ts'
export {
  passiveBreakdown, passiveIncome, baselinePassiveIncome, expenses, interest, totalExpense,
  totalDebt, creditLimit, availableCredit, maxBorrow, canBorrow, buyPricing, salePrice,
  saleProceeds, netWorth, escapeProgress, isWinConditionMet, previewSettlement, settlementBreakdown, previewBuy,
  maxRepayAmount, isValidRepayAmount, isValidBorrowAmount, buyDisabledReason, sellDisabledReason, canAffordReroll,
  eventOptionDisabledReason, rerollDisabledReason, replaceDisabledReason, previewReplace, REASON_TO_ERROR_CODE,
  rerollCost, availableActions, winStreak, isGameOver, cardDef,
} from './selectors.ts'
export type { DisabledReason, MultiplierStepReason, MultiplierStep, SettlementSlotStep, SettlementBreakdown } from './selectors.ts'
export { classifyArchetype, archetypeOutcome } from './archetype.ts'
export type { ArchetypeId, Outcome } from './archetype.ts'
export { DEFAULT_CONFIG, validateConfig } from './config/index.ts'
export { loanInterest, formatMoney } from './money.ts'
export { seedToRngState, nextUint32, nextInt } from './rng.ts'
export { serialize, deserialize, migrate, MIGRATIONS } from './save.ts'
export { newGameFixture, midGameFixture, oneTurnBeforeWinFixture, nearBankruptFixture } from './fixtures.ts'
export * as revenge from './revenge/index.ts'
