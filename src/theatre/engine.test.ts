import { describe, expect, it } from 'vitest'
import { ids, games, shows, play, compare, settle, initial, type State } from './engine'

describe('現金流劇場', () => {
  for (const id of ids)
    it(id + ' 每個可選分支都能走到終章並重算對照組', () => {
      const rules = games[id]
      let paths = 0,
        partial = 0,
        hit = 0
      const goal = shows[id].target
      const visit = (s: State, path: number[]) => {
        const scene = rules.scene(s, path.length)
        if (!scene) {
          const alternate = compare(id, path)
          if (path.length !== 10 || !alternate) throw Error('Missing comparison ' + id + ' ' + path)
          if (alternate.length !== 10) partial++
          if (rules.income(s) >= goal) hit++
          paths++
          return
        }
        const legal = scene.choices.filter((c) => c.once + s.cash >= 0)
        if (!legal.length || scene.choices.length < 2 || scene.choices.length > 3)
          throw Error('choices ' + id + ' ' + path)
        for (const choice of legal) {
          const next = settle(id, s, choice)
          if (
            next.cash < 0 ||
            !Number.isInteger(next.cash) ||
            next.earned < s.earned ||
            next.cash - s.cash !== choice.once + (next.earned - s.earned)
          )
            throw Error('bad balance ' + path + ' ' + choice.label)
          visit(next, [...path, scene.choices.indexOf(choice)])
        }
      }
      visit(initial(id), [])
      expect(partial).toBeLessThan(paths / 100)
      expect(hit).toBeGreaterThan(0)
      expect(hit).toBeLessThan(paths)
    })
  it('拒絕透支，回到上一步可重選，已售出的播放權不再付錢', () => {
    expect(play('dawn', [0, 0, 0]).state.cash).toBe(770)
    expect(play('dawn', [0, 1, 0, 1, 0]).log.length).toBe(5)
    expect(play('relay', [1, 1, 1, 0, 0]).log.length).toBe(4)
    expect(compare('dawn', [0, 1, 0, 0, 0, 1, 0, 0, 0, 0])?.length).toBe(7)
    const sold = play('echo', [0, 1, 0, 1, 1, 0, 0])
    const kept = play('echo', [0, 1, 0, 1, 1, 1, 0])
    expect(sold.log.at(-1)?.payout).toBe(0)
    expect(kept.log.at(-1)?.payout).toBe(10944)
    expect(sold.log.slice(0, 5)).toEqual(kept.log.slice(0, 5))
  })
})
