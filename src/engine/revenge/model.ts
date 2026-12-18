// Money is kept in whole NT dollars. The player owns the parent, which controls
// subsidiaries. Selling a stake in the parent never counts as spending its cash.
export const W = 10000
export const names = ['御膳餐飲','迅達冷鏈','皇冠飯店','曜城置地']
export type Art = 'rain' | 'driver' | 'dock' | 'duel'
export type State = {
  cash: number
  profit: number
  allies: number
  stake: number
  owned: number[]
  months: number
  path: number[]
}
export const initial = ():State => ({cash:3200,profit:0,allies:0,stake:100,owned:[],months:0,path:[]})
export const money = (n:number) => {
  const v = Math.abs(n)
  const yi = Math.floor(v/1e8)
  const rest = v%1e8
  const formatted = v>=W && v%100===0
    ? (yi ? yi+'億' : '') + (rest ? (rest/W).toLocaleString('zh-TW')+'萬' : '')
    : '$'+v.toLocaleString('zh-TW')
  return (n<0?'−':'')+formatted
}
export type Effect = {
  cash?:number
  profit?:number
  allies?:number
  sell?:number
  need?:number
  buy?:number
}
export type Choice = {label:string; after:string; effect:Effect; note?:string}
export type Scene = {
  title:string
  art:Art
  where:string
  body:string[]
  choices:Choice[]
  months?:number
}
export const pick = (label:string, after:string, effect:Effect = {},note?:string):Choice => ({label,after,effect,note})
export function reason(s:State,{effect:e}:Choice) {
  if (s.allies < (e.need??0)) return '還缺 '+((e.need??0)-s.allies)+' 位盟友'
  if (s.cash+(e.cash??0)<0) return '還差 '+money(-s.cash-e.cash!)
  return ''
}
export function terms({effect:e,note}:Choice) {
  return [e.cash && (e.cash>0?'＋':'')+money(e.cash),e.sell && '讓出母公司 '+e.sell+'%',
    e.profit && '月利 '+(e.profit>0?'＋':'')+money(e.profit),
    e.allies && '盟友 ＋'+e.allies,note].filter(Boolean).join(' · ')
}
export const chapter = (step:number) => Math.min(Math.floor(step / 5),3)
export const chapters = ['第一張訂單','斷他一條路','攻進三十八樓','最後的股東會']
export const takeover = (s:State,i:number) => s.owned.includes(i)
export function settle(s:State,event:Scene,i:number):State {
  const e=event.choices[i].effect
  const profit=s.profit+(e.profit??0)
  const months=event.months??0
  return {cash:s.cash+(e.cash??0)+profit*months,profit,months:s.months+months,
    stake:s.stake-(e.sell??0),allies:s.allies+(e.allies??0),
    owned:e.buy===undefined?s.owned:[...s.owned,e.buy],path:[...s.path,i]}
}
