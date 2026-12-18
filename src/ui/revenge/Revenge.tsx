import { Tutorial } from '../tutorial/Tutorial'
import { revenge } from '../tutorial/revenge'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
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
// Each column is one screen of text. Let the browser break CJK lines and
// reflow them on rotation, on browser toolbar changes and after font loading.
function Reader({children}:{children:ReactNode}){
  const text=useRef<HTMLDivElement>(null)
  const [page,setPage]=useState(0)
  const [count,setCount]=useState(1)
  useLayoutEffect(()=>{
    const el=text.current!
    function size(){
      if(!el.clientWidth) return
      const pages=Math.max(1,Math.round(el.scrollWidth/el.clientWidth))
      setCount(pages)
      setPage(i=>Math.min(i,pages-1))
    }
    size()
    const observer=new ResizeObserver(size)
    observer.observe(el)
    document.fonts.addEventListener('loadingdone',size)
    return ()=>{
      observer.disconnect()
      document.fonts.removeEventListener('loadingdone',size)
    }
  },[])
  return <div className="rv-reader">
    <div className="rv-window">
      <div className="rv-prose" ref={text} style={{transform:'translateX(-'+page*100+'%)'}}>{children}</div>
    </div>
    {count>1 && <nav className="rv-turn" aria-label="劇情翻頁">
      <button disabled={page===0} onClick={()=>setPage(page-1)}>‹ 上一頁</button>
      <span aria-live="polite">{page+1} / {count}</span>
      <button disabled={page===count-1} onClick={()=>setPage(page+1)} data-testid="rv-next">下一頁 ›</button>
    </nav>}
  </div>
}

function Popup({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{ref.current?.showModal()},[])
  return <dialog className="rv-log" ref={ref} onCancel={close} aria-label={title}
    onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <div>
      <header><h2>{title}</h2><Tutorial course={revenge}/><button onClick={close} aria-label="關閉">✕</button></header>
      {children}
    </div>
  </dialog>
}
function Log({s,close}:{s:R.State;close:()=>void}){
  const entries=R.history(s)
  const [index,select]=useState(-1)
  const entry=entries[index]
  return <Popup title="收購紀錄" close={close}>
    <select aria-label="選擇紀錄" value={index} onChange={e=>select(Number(e.target.value))}>
      <option value={-1}>集團總覽</option>
      {entries.map(({scene},i)=><option key={i} value={i}>{String(i+1).padStart(2,'0')} {scene.title}</option>).reverse()}
    </select>
    <Reader key={index}>
      {entry ? <>
        <p className="speech">{entry.year+23} 歲 ／ {entry.scene.where}</p>
        <Passage lines={entry.scene.body}/>
        <p className="speech">› {entry.choice.label} {R.terms(entry.choice)}</p>
        <p>{entry.choice.after}</p>
        <p>{entry.earned?'全年淨利 ＋'+R.money(entry.earned)+' · ':''}結餘 {R.money(entry.balance)}</p>
      </> : <>
        <Stats s={s}/><Board s={s}/>
        <p>選擇下的金額是單次收支。標有「經過一年」的決定會再把調整後的月利結算 12 次。盟友可以一起出價，不會消耗。持股指你在逆流集團的股份。</p>
        <p>要徹底獲勝，拿下四家，並保住逆流過半股份。故事中的金額和交易條件皆為虛構。</p>
        {!entries.length && <p>第一張紅單，還是空的。</p>}
      </>}
    </Reader>
  </Popup>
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
function Caption({last}:{last?:ReturnType<typeof R.history>[number]}){
  return <div className="rv-caption" role="status">
    <small>{last ? '▸ '+last.choice.label : '沈衡 ／ 24 歲 外送員'}</small>
    <p>{last?last.choice.after:'那時我口袋裡有一只戒指。分十二期買的，今晚才剛繳完。'}</p>
    {!!last?.earned && <em>這一年賺進 {R.money(last.earned)}</em>}
  </div>
}
function Passage({lines}:{lines:string[]}){
  return <>{lines.map((line,i)=><p key={i} className={line.startsWith('「')?'speech':''}>{line}</p>)}</>
}

// Reserve room for reading first. When a tall set of offers would leave too
// little text on screen, give those offers their own panel over the scene.
function Round({s,scene,play,children}:{s:R.State;scene:R.Scene;play:(s:R.State)=>void;children:ReactNode}){
  const slot=useRef<HTMLDivElement>(null)
  const offers=useRef<HTMLDivElement>(null)
  const [compact,setCompact]=useState(false)
  const [open,setOpen]=useState(false)
  useLayoutEffect(()=>{
    const frame=slot.current!, actions=offers.current!
    const resize=()=>setCompact(frame.clientHeight-actions.offsetHeight < 220)
    resize()
    const observer=new ResizeObserver(resize)
    observer.observe(frame)
    observer.observe(actions)
    return ()=>observer.disconnect()
  },[])
  const prompt=scene.months?'經過一年 ／ 新月利 × 12 入帳':scene.choices.some(c=>c.effect.buy!==undefined)?'簽約決策':'你的選擇'
  const choices=(hidden=false)=><div className="rv-choices">{scene.choices.map((c,i)=>{
    const why=R.reason(s,c)
    const desc=R.terms(c)
    return <button key={i} disabled={!!why} data-testid={hidden?undefined:'rv-pick-'+i} onClick={()=>play(R.choose(s,i))}>
      <i>{'ABCDE'[i]}</i><span>{c.label}
        {desc && <small>{desc}{why && <strong> {why}</strong>}</small>}
      </span><b>↗</b>
    </button>
  })}</div>
  return <div className="rv-slot" ref={slot}>
    {children}
    <div className={'rv-offers'+(compact?' rv-measure':'')} ref={offers} inert={compact}>
      <div className="rv-line">{prompt}</div>
      {choices(compact)}
    </div>
    {compact && <button className="rv-go rv-open" data-testid="rv-options" onClick={()=>setOpen(true)}>
      查看選項（{scene.choices.length}）<span>→</span>
    </button>}
    {open && <Popup title={prompt} close={()=>setOpen(false)}>
      <Stats s={s}/>{choices()}
    </Popup>}
  </div>
}
function Table({s,play,back}:{s:R.State;play:(s:R.State)=>void;back:()=>void}){
  const step=s.path.length
  const scene=R.story(s)
  const chapter=R.chapter(step)
  const end=step===R.steps?R.finale(s):null
  const caption=<Caption last={R.history(s).at(-1)}/>
  const reader=<Reader>{caption}<Passage lines={end?.body??scene.body}/></Reader>
  return <>
    <Stats s={s}/>
    <div className="rv-spread" key={step}>
      <section className="rv-side"><Art art={scene.art}/>{caption}</section>
      <article>
        {end ? <>
          <div className="rv-kicker">終局 ／ 收購 {s.owned.length} 家 ／ 持股 {s.stake}%</div>
          <h2>{end.title}</h2>
          {reader}
          <div className="rv-result">逆流集團 ／ 預估年利 <b>{end.annual}</b></div>
          <button className="rv-go" onClick={back}>收起紅單 <span>→</span></button>
        </> : <>
          <div className="rv-kicker">{scene.where} <span>{String(step+1).padStart(2,'0')} / {R.steps}</span></div>
          <h2>{scene.title}</h2>
          <Round s={s} scene={scene} play={play}>{reader}</Round>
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
type Practice = { game: R.State | null; play: (next: R.State) => void; log: boolean }
export function Revenge({exit,practice}:{exit:()=>void;practice?:Practice}){
  const [raw,setRaw]=useState(() => practice ? null : read())
  const [session,setGame]=useState<R.State|null>(null)
  const game=practice ? practice.game : session
  const [log,setLog]=useState(practice?.log ?? false)
  const [notice,setNotice]=useState('')
  const lock=useRef(0)
  function play(s:R.State){
    if(practice) return practice.play(s)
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
  }
  function back(){
    if(game)setGame(null)
    else exit()
  }
  return <main className="rv" data-testid="revenge">
    <div className="rv-shell">
      <header className="rv-bar">
        <button onClick={back}>‹ {game?'封面':'其他模式'}</button>
        <b><i/> {game?'惡意收購':'CASHFLOW QUEST'}</b>
        <Tutorial course={revenge} cover={!game}/>
        {game?<button onClick={()=>setLog(true)} data-testid="rv-log">收購紀錄 {game.owned.length}/4</button>:<small>劇情模式</small>}
      </header>
      {notice && <p role="alert">{notice}</p>}
      {game?<Table s={game} play={play} back={back}/>:<Cover saved={R.restore(raw)} play={play}/>}
      {game && log && <Log s={game} close={()=>setLog(false)}/>}
    </div>
  </main>
}
