import { describe, expect, it } from 'vitest'
import * as R from '../revenge/index.ts'

const route=(picks:Record<number,number>={})=>{
  let s=R.initial()
  for(let i=0;i<R.steps;i++){
    const options=R.story(s).choices
    s=R.choose(s,picks[i]??options.findIndex(c=>!R.reason(s,c)))
    expect(s.path.length).toBe(i+1)
  }
  return s
}

describe('惡意收購',()=>{
  it('tracks eight years of net income and four independent takeovers',()=>{
    const s=route()
    expect(s.months).toBe(96)
    expect(s.owned).toEqual([0,1,2,3])
    expect(s.stake).toBe(100)
    expect(R.finale(s).title).toContain('姓沈')
    const sum=R.history(s).reduce((cash,entry)=>cash+(entry.choice.effect.cash??0)+entry.earned,3200)
    expect(sum).toBe(s.cash)
    expect(R.restore(JSON.stringify(s.path))).toEqual(s)
    expect(R.choose(s,0)).toBe(s)
  })
  it('lets the founder lose control even after a clean sweep, and reclaim a skipped deal',()=>{
    const s=route({4:2,9:2,14:2,19:2})
    expect(s.stake).toBe(44)
    expect(s.owned).toHaveLength(4)
    expect(R.finale(s).title).toContain('替別人')
    const late=route({4:3,18:0,19:2})
    expect(late.owned).toContain(0)
    expect(R.finale(late).title).toContain('姓沈')
  })
  it('supports five distinct outcomes and three personal responses',()=>{
    const endings=[route(),route({4:2,9:2,14:2,19:2}),route({4:3,18:1,19:2}),
      route({19:3}),route({4:3,9:3,14:3,18:3,19:3})]
    expect(new Set(endings.map(s=>R.finale(s).title)).size).toBe(5)
    expect(new Set([0,1,2].map(i=>R.finale(route({20:i})).body[0])).size).toBe(3)
  })
  it('only offers the cold storage rescue to owners, and the tape to those who helped the valet',()=>{
    const scene=(flags:Record<number,number>,i:number)=>R.story(R.restore(JSON.stringify(route(flags).path.slice(0,i)))!)
    expect(scene({},7).choices.length).toBe(3)
    expect(scene({4:3},7).choices.length).toBe(2)
    expect(scene({0:1},13).choices.length).toBe(3)
    expect(scene({},13).choices.length).toBe(2)
  })
  it('blocks unaffordable choices and corrupt saves',()=>{
    expect(R.restore('[0,0,0,0,1]')).toBeNull()
    expect(R.restore('[1,1,1,0,0]')).toBeNull()
    for(const text of ['[4]','[0.5]','["0"]','{}','[',JSON.stringify(Array(22).fill(0))]) expect(R.restore(text)).toBeNull()
  })
  it('keeps at least two playable options including low-cash scenarios',()=>{
    let seed=5
    for(let trial=0;trial<250;trial++){
      let s=R.initial()
      for(let step=0;step<R.steps;step++){
        const choices=R.story(s).choices
        const valid=choices.map((c,i)=>R.reason(s,c)?-1:i).filter(i=>i>=0)
        if(valid.length<2 || choices.length>([4,9,14,18,19].includes(step)?5:3)) throw Error(String(step))
        seed=(Math.imul(seed,1664525)+1013904223)>>>0
        s=R.choose(s,valid[seed%valid.length])
        if(s.cash<0 || new Set(s.owned).size!==s.owned.length) throw Error(String(step))
      }
      expect(R.restore(JSON.stringify(s.path))).toEqual(s)
    }
  })
})
