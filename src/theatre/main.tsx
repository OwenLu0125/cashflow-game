import { createRoot } from 'react-dom/client'
import { useState, useRef, useLayoutEffect, type ReactNode } from 'react'
import { ids, games, shows, play, settle, compare, signed, money, type Id } from './engine'
import { Forecast } from './Forecast'
import { Art, Flow } from './Visual'
import { chime, silence } from './sound'
import './theatre.css'

const id = document.body.dataset.story as Id
const show = shows[id],
  rules = games[id],
  base = import.meta.env.BASE_URL
const movie = base + 'films/' + id + '.mp4'
const key = 'cq.theatre.v1.' + id
const paths = {
  go: 'M5 12h14m-6-6 6 6-6 6',
  play: 'M7 4v16l13-8Z',
  close: 'M5 5l14 14M19 5 5 19',
  sound: 'M3 10v4m4-7v10m5-15v20m5-15v10m4-7v4',
  mute: 'M3 10v4m4-7v10m5-15v20m4-13 6 6m0-6-6 6',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  book: 'M5 3h14v18l-4-2-3 2-3-2-4 2zM9 8h6M9 12h6',
  back: 'M4 9h10a6 6 0 010 12h-3M9 4 4 9l5 5',
  home: 'M3 11l9-8 9 8M6 9v12h12V9',
  pin: 'M19 10c0 6-7 11-7 11S5 16 5 10a7 7 0 1114 0M14 10a2 2 0 11-4 0 2 2 0 114 0',
}
function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill={name === 'play' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  )
}
function Modal({ name, close, children }: { name: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      aria-label={name}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section>
        <header>
          <strong>{name}</strong>
          <button aria-label="關閉" onClick={close}>
            <Icon name="close" />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  )
}
function load() {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (
      Array.isArray(data) &&
      data.every(Number.isInteger) &&
      data.length <= 10 &&
      play(id, data).log.length === data.length
    )
      return data as number[]
  } catch {
    /* Continue with in-memory progress. */
  }
  return []
}
export function App() {
  const [path, setPath] = useState(load)
  const [playing, setPlaying] = useState(false)
  const [panel, setPanel] = useState<'film' | 'menu' | 'ledger' | 'reset' | 'forecast' | null>(null)
  const [sound, setSound] = useState(true)
  const [offline, setOffline] = useState(false)
  const { scene, state: s, log } = play(id, path)
  const last = log.at(-1),
    end = rules.end(s),
    n = path.length
  const other = !scene ? compare(id, path) : null
  const same = other ? log[other.length - 1].state : s
  const next = ids[(ids.indexOf(id) + 1) % 3]
  function save(data: number[]) {
    setPath(data)
    try {
      localStorage.setItem(key, JSON.stringify(data))
      setOffline(false)
    } catch {
      setOffline(true)
    }
  }
  function start() {
    save([])
    setPanel(null)
    setPlaying(true)
    if (sound) chime(id)
  }
  function choose(i: number) {
    if (!scene) return
    const c = scene.choices[i]
    if (s.cash + c.once < 0) return
    save([...path, i])
    if (sound) chime(id, c.change?.song, n === 9)
  }
  const close = () => setPanel(null)
  return (
    <main className={playing ? 'play' : 'cover'} style={{ '--accent': show.accent } as React.CSSProperties}>
      {!playing && (
        <div className="picture">
          <Art id={id} />
        </div>
      )}
      <header className="top">
        <div className="brand">
          <svg width="34" height="32" viewBox="0 0 34 32" fill="var(--accent)" aria-hidden="true">
            <path d="M1 21h6v8H1zm9-7h6v15h-6zm9-7h6v22h-6zM30 0h2v3h3v2h-3v3h-2V5h-3V3h3z" />
          </svg>
          現金流劇場 <span>／ {show.episode}</span>
        </div>
        <nav>
          {playing && (
            <button
              aria-label="回封面"
              onClick={() => {
                setPlaying(false)
                silence()
              }}
            >
              <Icon name="home" />
            </button>
          )}
          <button
            aria-label={sound ? '關閉音效' : '開啟音效'}
            onClick={() => {
              if (!sound) chime(id, s.song)
              else silence()
              setSound(!sound)
            }}
          >
            <Icon name={sound ? 'sound' : 'mute'} />
          </button>
          <button onClick={() => setPanel(playing ? 'ledger' : 'menu')}>
            <Icon name={playing ? 'book' : 'grid'} />
            {playing ? '帳本' : '選集'}
          </button>
        </nav>
      </header>
      {!playing ? (
        <>
          <section className="intro">
            <div className="eyebrow">
              <Icon name="pin" />
              台北・{show.place}
              <i />
              {show.time}
            </div>
            <h1>
              {show.title.slice(0, -2)}
              <em>{show.title.slice(-2)}</em>
            </h1>
            <p>
              {show.hook}
              <br />
              {show.question}
            </p>
            <div className="launch">
              <button
                className="primary"
                onClick={() => {
                  setPlaying(true)
                  if (sound) chime(id)
                }}
              >
                {n ? (scene ? '繼續故事' : '查看結局') : '開始故事'}
                <Icon name="go" />
              </button>
              <button
                onClick={() => {
                  silence()
                  setPanel('film')
                }}
              >
                <Icon name="play" />
                宣傳片 <small>00:30</small>
              </button>
            </div>
            {n > 0 && (
              <button className="restart" onClick={() => setPanel('reset')}>
                從頭開始
              </button>
            )}
          </section>
          <div className="pagination">
            {ids.map((k) => (
              <a key={k} aria-label={shows[k].title} className={id === k ? 'current' : ''} href={base + k + '/'}>
                {shows[k].episode}
              </a>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="visual">
            <div className="picture" key={scene?.image ?? end.image}>
              <Art id={id} index={scene?.image ?? end.image} />
            </div>
            <div className="stamp">
              <b>{show.title}</b> ／ {scene?.location ?? '終章'}
            </div>
            <Flow id={id} s={s} />
          </div>
          <article>
            <div className="ledger" aria-live="polite">
              <div>
                手上現金<b>{money(s.cash)}</b>
              </div>
              <div>
                每{show.unit}
                {id === 'echo' ? '版稅' : id === 'relay' ? '分帳' : '淨利'}
                <b>{money(rules.income(s))}</b>
              </div>
              <button
                className={n === rules.pivot ? 'simulate' : ''}
                onClick={() => setPanel(n === rules.pivot ? 'forecast' : 'ledger')}
              >
                {n === rules.pivot ? '快轉試算' : '查帳'} <Icon name="go" />
              </button>
            </div>
            <div className="rail">
              <div style={{ width: n * 10 + '%' }} />
            </div>
            <section className="chapter" key={n}>
              <div className="line">
                <span>{scene ? '第 ' + String(n + 1).padStart(2, '0') + ' 幕 ／ 10' : '故事結局'}</span>
                {s.song > 0 && (
                  <button
                    onClick={() => {
                      setSound(true)
                      chime(id, s.song)
                    }}
                  >
                    ♫ 重播
                  </button>
                )}
                {n > 0 && (
                  <button
                    onClick={() => {
                      save(path.slice(0, -1))
                      silence()
                    }}
                  >
                    <Icon name="back" />
                    上一步
                  </button>
                )}
              </div>
              <h2>{scene?.title ?? end.title}</h2>
              <p>{scene?.text ?? end.text}</p>
              {last && (
                <button className="receipt" aria-live="polite" onClick={() => setPanel('ledger')}>
                  <span>{last.choice.result}</span>
                  <b>{signed(last.choice.once + last.payout)}</b>
                </button>
              )}
              {scene ? (
                <div className="decisions">
                  {scene.choices.map((c, i) => {
                    const shortage = -(s.cash + c.once),
                      delta = rules.income(settle(id, s, c)) - rules.income(s)
                    return (
                      <button key={i} disabled={shortage > 0} onClick={() => choose(i)}>
                        <i>{'ABC'[i]}</i>
                        <span>
                          {c.label}
                          <small>{c.detail}</small>
                        </span>
                        <b>
                          {shortage > 0 ? (
                            '還差 ' + money(shortage)
                          ) : c.once ? (
                            signed(c.once)
                          ) : delta ? (
                            signed(delta) + '／' + show.unit
                          ) : (
                            <Icon name="go" />
                          )}
                        </b>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <>
                  {other && (
                    <div className="whatif">
                      <strong>如果當時選「{other.choice}」</strong>
                      <span>
                        {other.length < n
                          ? '第 ' + (other.length + 1) + ' 幕會缺錢。第 ' + other.length + ' 幕時，'
                          : ''}
                        現金
                        {other.cash === same.cash
                          ? '一樣多'
                          : (other.cash > same.cash ? '會多 ' : '會少 ') + money(Math.abs(other.cash - same.cash))}
                        ，每{show.unit}收入會是 {money(other.income)}。
                      </span>
                      <button onClick={() => save(path.slice(0, rules.pivot))}>回到那一刻再選一次 ↗</button>
                    </div>
                  )}
                  <div className="finish">
                    <button onClick={start}>重新開始</button>
                    <a className="primary" href={base + next + '/'}>
                      下一篇 · {shows[next].title} <Icon name="go" />
                    </a>
                  </div>
                </>
              )}
            </section>
            <footer>
              {offline
                ? '無法儲存，關閉網頁會失去進度'
                : !n
                  ? show.goal
                  : n === rules.pivot
                    ? '想看長期差別？點上方「快轉試算」。'
                    : !scene
                      ? (rules.income(s) >= show.target ? '達成目標 · ' : '再試一次 · ') + show.goal
                      : show.goal}
            </footer>
          </article>
        </>
      )}
      {panel === 'forecast' && scene && (
        <Modal name="把時間往後拉" close={close}>
          <Forecast id={id} s={s} scene={scene} />
          <button className="primary" onClick={close}>
            回去做決定
          </button>
        </Modal>
      )}
      {panel === 'menu' && (
        <Modal name="現金流劇場 ／ 選集" close={close}>
          <div className="catalog">
            {ids.map((k) => (
              <a href={base + k + '/'} key={k}>
                <Art id={k} />
                <span>
                  {shows[k].episode} {shows[k].title}
                </span>
                <Icon name="go" />
              </a>
            ))}
          </div>
        </Modal>
      )}
      {panel === 'film' && (
        <Modal name={show.title + ' ／ 30 秒宣傳片'} close={close}>
          <video controls playsInline autoPlay src={movie} />
          <a className="download" href={movie} download>
            下載影片 ↓
          </a>
        </Modal>
      )}
      {panel === 'reset' && (
        <Modal name="重新開始這一篇？" close={close}>
          <p>這一篇的進度會被取代，其他故事的存檔會保留。</p>
          <button className="primary" onClick={start}>
            確定重玩
          </button>
        </Modal>
      )}
      {panel === 'ledger' && (
        <Modal name={show.title + ' ／ 帳本'} close={close}>
          <h3>{show.goal}</h3>
          <p>{rules.formula(s)}</p>
          <Flow id={id} s={s} />
          <h3>
            已結算 {s.periods} {show.unit} ・持續收入合計 {money(s.earned)}
          </h3>
          {log
            .slice()
            .reverse()
            .map(({ choice, payout, state }, i) => (
              <div className="entry" key={i}>
                <strong>
                  {n - i} {choice.label}
                </strong>
                <b>{money(state.cash)}</b>
                <small>
                  單次 {signed(choice.once)}
                  {choice.time ? ' ＋ ' + choice.time + show.unit + '結算 ' + signed(payout) : ''}
                </small>
                <p>{choice.result}</p>
              </div>
            ))}
          <p>起始現金 {money(rules.start)}。只計入故事中的收支，金額為遊戲設定。進度自動存在這台裝置。</p>
        </Modal>
      )}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
