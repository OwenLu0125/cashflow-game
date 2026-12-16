import { expect, test } from 'vitest'
import { ARCHETYPES } from './archetypes'
import type { ArchetypeId } from './engine'

test('ending archetypes have the design stamp colors and copy for each possible outcome', () => {
  const colors: Record<ArchetypeId, string> = {
    blank: '#8E86B5', leverage: '#FF4F7B', compound: '#FFC24B', frugal: '#7FD1AE',
    landlord: '#F2A541', business: '#FF6B57', mixed: '#C9C3E6',
  }
  expect(Object.keys(ARCHETYPES).sort()).toEqual(Object.keys(colors).sort())
  for (const [id, copy] of Object.entries(ARCHETYPES)) {
    expect(copy.color).toBe(colors[id as ArchetypeId])
    expect(copy.name).toMatch(/\S/)
    expect(copy.hint).toMatch(/\S/)
    for (const outcome of ['won', 'bankrupt', 'timeout'] as const) {
      if (id === 'blank' && outcome === 'won') expect(copy.tagline[outcome]).toBeNull()
      else expect(copy.tagline[outcome]).toMatch(/\S/)
    }
  }
})
