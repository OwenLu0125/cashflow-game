import { major } from '../money.ts'
import type { BankLoanConfig } from '../types.ts'

/** Bank loan terms. PLACEHOLDER numbers. */
export const BANK_LOAN: BankLoanConfig = {
  /** PLACEHOLDER: borrow in multiples of this. */
  step: major(1000),
  /** PLACEHOLDER: 100 bps = 1 % per month, interest-only. */
  monthlyRateBps: 100,
  /** PLACEHOLDER: limit = salary × 3. */
  maxPrincipalSalaryMultiple: 3,
}
