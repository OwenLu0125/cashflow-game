import { initial, money, names, reason, settle, takeover } from './model.ts'
import type { State } from './model.ts'
import { story } from './story.ts'
export * from './model.ts'
export { story }

export const steps = 21
export function choose(s:State,i:number):State {
  if(s.path.length>=steps || !Number.isInteger(i)) return s
  const event=story(s)
  const choice=event.choices[i]
  if(!choice || reason(s,choice)) return s
  return settle(s,event,i)
}
export function restore(raw:string|null) {
  if(!raw) return null
  try {
    const path=JSON.parse(raw)
    if(!Array.isArray(path) || path.length>steps) return null
    let s=initial()
    for(const i of path) {
      const next=choose(s,i)
      if(next===s) return null
      s=next
    }
    return s
  } catch { return null }
}
export function history(s:State) {
  let prev=initial()
  return s.path.map(i=>{
    const scene=story(prev)
    const choice=scene.choices[i]
    const next=settle(prev,scene,i)
    const entry={scene,choice,year:prev.months/12+1,earned:(scene.months??0)*next.profit,balance:next.cash}
    prev=next
    return entry
  })
}
export function finale(s:State) {
  const lost=s.stake<=50
  const swept=s.owned.length===4
  const won=takeover(s,3)
  const missed=names.filter((_,i)=>!takeover(s,i))
  const title=lost?'替別人買下了全世界':swept?'整座城，換我姓沈':won?'先斬王，再收城':s.owned.length?'他退出了牌桌':'第五塊招牌'
  const retort=[
    '周曜廷蹲了下去。我以為他會撿錢。他只撿走那張紅單，用拇指摸了摸背面，問我：「你是那天晚上就寫好了？」我說對。',
    '後照鏡裡，他站在當年我站的位置。那一小塊雨棚原來窄成這樣。紅燈轉綠，我踩下油門，沒再回頭。',
    '隔天八點五十七分，櫃檯來電。「沈董，周先生問，頭髮一定要染回黑色嗎？」我把電話交給阿哲。這個問題他笑了整整三分鐘才有辦法回答。',
  ][s.path[20]]
  const empire=lost
    ? '十點，兩家金主聯手改選。我的董事長名牌只擺了九個小時。'+(swept?'四家公司的確全在逆流旗下。':'曜城的地契確實進了逆流的保險箱。')+'手握 '+s.stake+'% 的我，得先敲門，才能進自己那間辦公室。'
    : swept?'早上九點，御膳送第一批餐，迅達的車開進皇冠後門，曜城置地的租金進了逆流的帳。四份報表，最後的簽名欄全是我。八年前，我站在這裡等人下樓拿壽司。'
      : won?'董事長辦公室在三十八樓。我把桌子轉了個方向，正好能看見'+missed[0]+'的招牌。秘書問我第一場會要約誰。我拿起紅筆，在玻璃上圈住了它。'
        : '三個月後，銀行拍賣了周家的大樓。'+(s.owned.length?'我把拿下的'+s.owned.map(i=>names[i]).join('、')+'留在手裡。':'紅單上四家公司，我最後一家也沒買。')+'對街，逆流的新招牌先亮了。這回換他們來問我，樓下還有沒有空位。'
  const love=s.path[12]===0
    ? '子晴送來今年第一筆婚宴分紅報表。她說：「你以前答應我的那些事，現在都做得到了。」我簽完名字推回去。「林總監，下一季的目標再加兩成。」'
    : '子晴傳來一張照片。那間漏水套房的招租廣告，下面一行字。「要是當年我再等一年呢？」我打了很久，最後只回了一句。「第一年我還在送早餐。」'
  const close=lost?'這次我把那兩家金主的名字，寫在一張新紙上。':swept?'我在紅單的影本上蓋下最後一個章。全數收購。':'門口有人在等我簽下一張單。這次，輪到我開價了。'
  return {title,body:[retort,empire,love,close],annual:money(s.profit*12)}
}
