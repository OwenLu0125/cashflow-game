import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Course } from './course'
import './tutorial.css'

type Screen = 'settings' | 'guide' | 'manual'

function Guide({ course, close }: { course: Course; close: () => void }) {
  const [path, setPath] = useState<number[]>([])
  const lesson = course.lesson(path)
  const done = !lesson.actions.length
  return <>
    <div className="tu-progress" aria-hidden="true">
      {Array.from({ length: course.steps }, (_, i) => <span key={i} className={i <= path.length ? 'lit' : ''}/>)}
    </div>
    <div className="tu-content" aria-live="polite" aria-atomic="true">
      <div className="tu-copy">
        <small>練習 {path.length+1} / {course.steps} · 不影響存檔</small>
        <h3>{lesson.title}</h3>
        <p>{lesson.text}</p>
      </div>
      <div className="tu-play">
        <dl>{lesson.facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        {lesson.actions.map((action, i) =>
          <button className="tu-action" key={i} onClick={() => setPath([...path, typeof action === 'string' ? i : action.index])}>
            {typeof action === 'string' ? action : action.label}
          </button>)}
        {done && <button className="tu-action" onClick={close}>完成教學</button>}
      </div>
    </div>
    <footer>
      <button disabled={!path.length} onClick={() => setPath(path.slice(0, -1))}>‹ 上一步</button>
      <button disabled={!path.length} onClick={() => setPath([])}>重新練習</button>
    </footer>
  </>
}

function Manual({ course, close }: { course: Course; close: () => void }) {
  const [index, setIndex] = useState(0)
  const [title, text, tip] = course.topics[index]
  return <>
    <select aria-label="查詢主題" value={index} onChange={e => setIndex(Number(e.target.value))}>
      {course.topics.map(([name], i) => <option key={name} value={i}>{i+1} {name}</option>)}
    </select>
    <div className="tu-content" aria-live="polite">
      <div className="tu-copy">
        <small>{course.name} · {index+1} / {course.topics.length}</small>
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
      <p className="tu-tip">{tip}</p>
    </div>
    <footer>
      <button disabled={!index} onClick={() => setIndex(index-1)}>‹ 上一題</button>
      {index+1 < course.topics.length
        ? <button onClick={() => setIndex(index+1)}>下一題 ›</button>
        : <button onClick={close}>讀完了</button>}
    </footer>
  </>
}

function Panel({ course, initial, close, shortcut, toggle }: {
  course: Course; initial: Screen; close: () => void; shortcut: boolean; toggle: () => void
}) {
  const [screen, setScreen] = useState(initial)
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  useLayoutEffect(() => { heading.current?.focus({ preventScroll: true }) }, [screen])
  return <dialog ref={ref} className={'tu-panel tu-'+course.id} aria-labelledby="tu-heading"
    onCancel={e => { e.preventDefault(); e.stopPropagation(); close() }}>
    <header>
      {screen !== 'settings' && <button onClick={() => setScreen('settings')}>‹ 設定</button>}
      <h2 id="tu-heading" tabIndex={-1} ref={heading}>
        {screen === 'settings' ? '設定' : screen === 'guide' ? '引導式教學' : '說明式教學'}
      </h2>
      <button aria-label="關閉教學與設定" onClick={close}>✕</button>
    </header>
    {screen === 'settings' ? <>
      <small>{course.name} ／ 新手教學</small>
      <div className="tu-modes">
        <button onClick={() => setScreen('guide')}>
          <strong>引導式教學</strong>{course.intro}
        </button>
        <button onClick={() => setScreen('manual')}>
          <strong>說明式教學</strong>照主題查規則，隨時回來翻閱。
        </button>
      </div>
      <label><input type="checkbox" checked={shortcut} onChange={toggle}/>在封面顯示「新手教學」捷徑</label>
    </> : screen === 'guide' ? <Guide course={course} close={close}/> : <Manual course={course} close={close}/>}
  </dialog>
}

export function Tutorial({ course, cover = false, onOpenChange }: {
  course: Course; cover?: boolean; onOpenChange?: (open: boolean) => void
}) {
  const [screen, setScreen] = useState<Screen | null>(null)
  const key = 'cq.tutorial.'+course.id+'.shortcut'
  function readShortcut(fallback = true) {
    try { return localStorage.getItem(key) !== 'off' } catch { return fallback }
  }
  const [shortcut, setShortcut] = useState(readShortcut)
  function open(next: Screen | null) {
    if (next) setShortcut(readShortcut(shortcut))
    setScreen(next)
    onOpenChange?.(next !== null)
  }
  function toggle() {
    setShortcut(!shortcut)
    try { localStorage.setItem(key, shortcut ? 'off' : 'on') } catch { /* Session only. */ }
  }
  return <div className="tu-tools" onClick={e => e.stopPropagation()}>
    {cover && shortcut && <button type="button" className="tu-shortcut" onClick={() => open('guide')}>新手教學</button>}
    <button type="button" aria-label="設定" className="tu-settings" onClick={() => open('settings')}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M3 6h3m6 0h9M3 18h9m6 0h3"/><circle cx="9" cy="6" r="3"/><circle cx="15" cy="18" r="3"/>
      </svg><span>設定</span>
    </button>
    {screen && createPortal(<Panel initial={screen} course={course} close={() => open(null)}
      shortcut={shortcut} toggle={toggle}/>, document.body)}
  </div>
}
