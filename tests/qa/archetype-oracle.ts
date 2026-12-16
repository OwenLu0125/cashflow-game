import { DEFAULT_CONFIG } from '../../src/engine/index.ts'
import { boardPassive } from './oracle.ts'
import { cardOf, type QaState } from './qa-harness.ts'

export type ArchetypeId = 'blank' | 'leverage' | 'compound' | 'frugal' | 'landlord' | 'business' | 'mixed'
export type ArchetypeOutcome = 'won' | 'bankrupt' | 'timeout'

export const ARCHETYPE_ORDER: ArchetypeId[] = ['blank', 'leverage', 'compound', 'frugal', 'landlord', 'business', 'mixed']

export interface ArchetypeOptions {
  /** Defaults to the current state.salary per §10.1. 'profession' uses the base salary in DEFAULT_CONFIG. */
  salarySource?: 'state' | 'profession'
  /** Defaults to '>=' per §10.2, so emergency principal equal to salary qualifies. */
  emergencyThreshold?: '>=' | '>'
  /** Defaults to '>=' per §10.2, so a multiplier of exactly 1200 permille qualifies. */
  compoundThreshold?: '>=' | '>'
  /** Defaults to false per §10.2, which counts physical and digital cards for business. */
  marketCountsTowardBusiness?: boolean
}

type ArchetypeState = Pick<QaState, 'board' | 'loans' | 'salary' | 'profession' | 'cycle'>

function salaryFor(state: ArchetypeState, source: ArchetypeOptions['salarySource']): number {
  if (source !== 'profession') return state.salary
  const profession = DEFAULT_CONFIG.professions.find(({ id }) => id === state.profession.id)
  if (!profession) throw new Error(`DEFAULT_CONFIG has no profession ${state.profession.id}`)
  return profession.salary
}

function reaches(value: number, threshold: number, comparison: '>=' | '>' = '>='): boolean {
  return comparison === '>' ? value > threshold : value >= threshold
}

/** Evaluate §10.2 conditions before applying priority. Same-kind personal and emergency principals are each summed. */
export function inspectArchetypeOracle(state: ArchetypeState, options: ArchetypeOptions = {}) {
  const board = state.board.map(({ cardId }) => cardOf(cardId))
  const tags = { property: 0, market: 0, physical: 0, digital: 0, frugal: 0 }
  for (const { tag } of board) tags[tag]++
  const { mult } = boardPassive(board, { cycle: state.cycle.current, digitalPct: state.profession.digitalCashflowPct })

  let personalPrincipal = 0
  let emergencyPrincipal = 0
  let hasEmergencyLoan = false
  let hasAssetLoan = false
  for (const { kind, principal } of state.loans) {
    if (kind === 'personal') personalPrincipal += principal
    if (kind === 'emergency') {
      hasEmergencyLoan = true
      emergencyPrincipal += principal
    }
    if (kind === 'asset') hasAssetLoan = true
  }

  const businessCards = tags.physical + tags.digital + (options.marketCountsTowardBusiness ? tags.market : 0)
  const matches: Record<Exclude<ArchetypeId, 'mixed'>, boolean> = {
    blank: board.length === 0,
    leverage: board.length >= 2 && (
      personalPrincipal > 0 ||
      (hasEmergencyLoan && reaches(emergencyPrincipal, salaryFor(state, options.salarySource), options.emergencyThreshold))
    ),
    compound: reaches(mult, 1200, options.compoundThreshold),
    frugal: tags.frugal >= 2,
    landlord: tags.property >= 2 || (tags.property >= 1 && hasAssetLoan),
    business: businessCards >= 2,
  }
  return { mult, matches }
}

export function classifyArchetypeOracle(state: ArchetypeState, options?: ArchetypeOptions): ArchetypeId {
  const { matches } = inspectArchetypeOracle(state, options)
  for (const id of ARCHETYPE_ORDER) {
    if (id === 'mixed' || matches[id]) return id
  }
  return 'mixed'
}

export function archetypeOutcomeOracle({ status }: Pick<QaState, 'status'>): ArchetypeOutcome {
  if (status.kind === 'won') return 'won'
  if (status.kind === 'lost' && (status.reason === 'bankrupt' || status.reason === 'timeout')) return status.reason
  throw new Error('Archetype outcome requires a won or lost game with a valid reason')
}
