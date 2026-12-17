import { useEffect, useRef, useState } from 'react'
import { revenge as R } from '../game/engine'
import './revenge.css'

const key='cq.revenge.v1'
function read(){
  try {return localStorage.getItem(key)} catch {return null}
}
function Art({art}:{art:R.Art}){
  return <div className={'rv-art rv-'+art} aria-hidden="true"><div/></div>
}
function Board({s}:{s:R.State}){
  return <div className="rv-board" aria-label="周家產業">
    {R.names.map((name,i)=><div key={name} className={R.takeover(s,i)?'held':''}>
      <span>0{i+1}</span><b>{name}</b>
      <small>{R.takeover(s,i)?'✓ 已收購':i===3&&s.path.length>=20?'銀行接管':'周家'}</small>
    </div>)}
  </div>
}
function Stats({s}:{s:R.State}){
  return <div className="rv-stats">
    <span>可用資金<b>{R.money(s.cash)}</b></span>
    <span>每月淨利<b>{R.money(s.profit)}</b></span>
    <span>盟友<b>{s.allies} 位</b></span>
    <span>我的持股<b>{s.stake}%</b></span>
  </div>
}
function Log({s,close}:{s:R.State;close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{ref.current?.showModal()},[])
  return <dialog className="rv-log" ref={ref} aria-label="收購紀錄" onCancel={close}
    onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <div>
      <header><h2>收購紀錄</h2><button onClick={close} aria-label="關閉紀錄">✕</button></header>
      <Stats s={s}/>
      <p>選擇下的金額是單次收支。標有「經過一年」的決定會再把調整後的月利結算 12 次。盟友可以一起出價，不會消耗。持股指你在逆流集團的股份。</p>
      <p>要徹底獲勝，拿下四家，並保住逆流過半股份。故事中的金額和交易條件皆為虛構。</p>
      {s.path.length===0 && <p>第一張紅單，還是空的。</p>}
      {R.history(s).map(({scene,choice,year,earned,balance},i)=><details key={i}>
        <summary>{String(i+1).padStart(2,'0')} {scene.title}</summary>
        <small>{year+23} 歲 ／ {scene.where}</small>
        {scene.body.map(line=><p key={line}>{line}</p>)}
        <b>› {choice.label} {R.terms(choice)}</b>
        <p>{choice.after}</p>
        <small>{earned?'全年淨利 ＋'+R.money(earned)+' · ':''}結餘 {R.money(balance)}</small>
      </details>).reverse()}
    </div>
  </dialog>
}
function Cover({saved,play}:{saved:R.State|null;play:(s:R.State)=>void}){
  const [confirm,setConfirm]=useState(false)
  const finished=saved?.path.length===R.steps
  return <section className="rv-cover">
    <Art art={saved && saved.path.length>=14?'duel':'rain'}/>
    <div className="rv-covertext">
      <div className="rv-kicker">TAIPEI ／ 商戰復仇篇</div>
      <h1>惡意<span>收購</span></h1>
      {confirm?<p>從那場雨重新開始？<br/>會覆蓋復仇篇進度，其他篇章的存檔會保留。</p>:saved?
        <p>{24+saved.months/12} 歲 ／ 已收購 {saved.owned.length} 家<br/>{finished?R.finale(saved).title:R.story(saved).title}</p>:
        <p>那一晚，他摟著我女友，叫我去替他開車。<br/>八年後，我要他親手交出整個集團。</p>}
      {saved && !confirm ? <>
        <button className="rv-go" data-testid="rv-resume" onClick={()=>play(saved)}>{finished?'重看結局':'繼續收購'}<span>→</span></button>
        <button className="rv-reset" onClick={()=>setConfirm(true)}>重新開始</button></>:
        <>
          <button className="rv-go" data-testid="rv-start" onClick={()=>play(R.initial())}>{confirm?'確定重來':'回到那一晚'}<span>→</span></button>
          {confirm?<button className="rv-reset" onClick={()=>setConfirm(false)}>取消</button>:<small>21 次決定 ／ 5 種結局 ／ 自動存檔</small>}
        </>}
    </div>
    <span className="rv-valet">VALET · 取車聯 <b>№ 0017</b></span>
  </section>
}
function Side({s,art}:{s:R.State;art:R.Art}){
  const last=R.history(s).at(-1)
  return <section className="rv-side">
    <Art art={art}/>
    <div className="rv-caption" role="status">
      <small>{last ? '▸ '+last.choice.label : '沈衡 ／ 24 歲 外送員'}</small>
      <p>{last?last.choice.after:'那時我口袋裡有一只戒指。分十二期買的，今晚才剛繳完。'}</p>
      {!!last?.earned && <em>這一年賺進 {R.money(last.earned)}</em>}
    </div>
  </section>
}
function Passage({lines}:{lines:string[]}){
  return <div className="rv-prose">{lines.map((line,i)=><p key={i} className={line.startsWith('「')?'speech':''}>{line}</p>)}</div>
}
function Table({s,play,back}:{s:R.State;play:(s:R.State)=>void;back:()=>void}){
  const step=s.path.length
  const scene=R.story(s)
  const chapter=R.chapter(step)
  const end=step===R.steps?R.finale(s):null
  return <>
    <Stats s={s}/>
    <div className="rv-spread" key={step}>
      <Side s={s} art={scene.art}/>
      <article>
        {end ? <>
          <div className="rv-kicker">終局 ／ 收購 {s.owned.length} 家 ／ 持股 {s.stake}%</div>
          <h2>{end.title}</h2>
          <Passage lines={end.body}/>
          <div className="rv-result">逆流集團 ／ 預估年利 <b>{end.annual}</b></div>
          <button className="rv-go" onClick={back}>收起紅單 <span>→</span></button>
        </> : <>
          <div className="rv-kicker">{scene.where} <span>{String(step+1).padStart(2,'0')} / {R.steps}</span></div>
          <h2>{scene.title}</h2>
          <Passage lines={scene.body}/>
          <div className="rv-line">{scene.months?'經過一年 ／ 新月利 × 12 入帳':scene.choices.some(c=>c.effect.buy!==undefined)?'簽約決策':'你的選擇'}</div>
          <div className="rv-choices">{scene.choices.map((c,i)=>{
            const why=R.reason(s,c)
            const desc=R.terms(c)
            return <button key={i} disabled={!!why} data-testid={'rv-pick-'+i} onClick={()=>play(R.choose(s,i))}>
              <i>{'ABCDE'[i]}</i><span>{c.label}
                {desc && <small>{desc}{why && <strong> {why}</strong>}</small>}
              </span><b>↗</b>
            </button>
          })}</div>
        </>}
      </article>
    </div>
    <div className="rv-ledger">
      <div><small>{end?'最終戰果':'第 '+(chapter+1)+' 章 ／ '+(24+s.months/12)+' 歲'}</small>
        <b>{end?'逆流集團':R.chapters[chapter]}</b></div>
      <Board s={s}/>
    </div>
  </>
}
export function Revenge({exit}:{exit:()=>void}){
  const [raw,setRaw]=useState(read)
  const [game,setGame]=useState<R.State|null>(null)
  const [log,setLog]=useState(false)
  const [notice,setNotice]=useState('')
  const lock=useRef(0)
  function play(s:R.State){
    if(performance.now()<lock.current) return
    const next=JSON.stringify(s.path)
    try {
      if(localStorage.getItem(key)!==raw) {
        setNotice('另一頁有更新，請重新整理後再繼續。')
        return
      }
      localStorage.setItem(key,next)
    }catch{setNotice('瀏覽器無法存檔，請在這一頁玩完。')}
    lock.current=performance.now()+260
    setRaw(next)
    setGame(s)
    window.scrollTo(0,0)
  }
  function back(){
    if(game)setGame(null)
    else exit()
    window.scrollTo(0,0)
  }
  return <main className="rv" data-testid="revenge">
    <div className="rv-shell">
      <header className="rv-bar">
        <button onClick={back}>‹ {game?'封面':'其他模式'}</button>
        <b><i/> {game?'惡意收購':'CASHFLOW QUEST'}</b>
        {game?<button onClick={()=>setLog(true)} data-testid="rv-log">收購紀錄 {game.owned.length}/4</button>:<small>劇情模式</small>}
      </header>
      {notice && <p role="alert">{notice}</p>}
      {game?<Table s={game} play={play} back={back}/>:<Cover saved={R.restore(raw)} play={play}/>}
      {game && log && <Log s={game} close={()=>setLog(false)}/>}
    </div>
  </main>
}
