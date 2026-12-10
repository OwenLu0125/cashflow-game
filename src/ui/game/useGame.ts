/**
 * The single adapter hook between React and the real engine (src/engine).
 * Components never compute game math: they render `view` and call `actions`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as E from './engine.ts'
import { hasSaveChanged, readSave, removeSave, SAVE_KEY, writeSave } from './saveStorage.ts'
import type { SaveVersion } from './saveStorage.ts'
import type { LogEntry, Money } from './types.ts'
import { deriveView, feedFor, monthStartFeed, offerView } from './viewModel.ts'

export type { BoardCardView, GameView } from './viewModel.ts'

export type ScenarioId = 'start' | 'mid' | 'pre-win' | 'near-bankrupt'

/** QA / prototype quick-starts = the engine's own deterministic fixtures. */
export const SCENARIOS: { id: ScenarioId; label: string; blurb: string; fixture: E.GameState }[] = [
  { id: 'start', label: '開局', blurb: `${E.newGameFixture.profession.name}・第 ${E.newGameFixture.turn} 月`, fixture: E.newGameFixture },
  { id: 'mid', label: '中盤', blurb: `${E.midGameFixture.profession.name}・第 ${E.midGameFixture.turn} 月・${E.midGameFixture.board.length} 張資產`, fixture: E.midGameFixture },
  { id: 'pre-win', label: '勝利前一回合', blurb: `${E.oneTurnBeforeWinFixture.profession.name}・第 ${E.oneTurnBeforeWinFixture.turn} 月・勝利燈 ${E.oneTurnBeforeWinFixture.winStreak}`, fixture: E.oneTurnBeforeWinFixture },
  { id: 'near-bankrupt', label: '瀕臨破產', blurb: `${E.nearBankruptFixture.profession.name}・第 ${E.nearBankruptFixture.turn} 月`, fixture: E.nearBankruptFixture },
]

interface Session {
  game: E.GameState
  autosave: boolean
  /** Board and table as they were when END_TURN was dispatched. */
  settledFrom: { game: E.GameState; log: LogEntry[] } | null
  log: LogEntry[]
  lastError: E.EngineError | null
}

const newSeed = () => `ui-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`
let reqCounter = 0
const requestId = () => `ui-${Date.now().toString(36)}-${(reqCounter++).toString(36)}`

function start(game: E.GameState, autosave: boolean): Session {
  return { game, autosave, settledFrom: null, log: monthStartFeed(game).reverse(), lastError: null }
}

function rememberActiveRun(seed: string | null) {
  // History state belongs to this page entry and survives a reload.
  if ((window.history.state?.cashflowActiveSeed ?? null) === seed) return
  window.history.replaceState({ ...window.history.state, cashflowActiveSeed: seed }, '')
}

function apply(sess: Session, action: E.GameAction): Session {
  const r = E.dispatch(sess.game, action)
  if (r.error) return { ...sess, lastError: r.error }
  const feed = feedFor(sess.game, r.state, action)
  return {
    ...sess,
    game: r.state,
    settledFrom: action.type === 'END_TURN' ? { game: sess.game, log: sess.log } : sess.settledFrom,
    log: [...feed.reverse(), ...sess.log].slice(0, 40),
    lastError: null,
  }
}

export function useGame() {
  const [initial] = useState(() => {
    const saved = readSave()
    const session = saved.kind === 'ready' &&
      window.history.state?.cashflowActiveSeed === saved.state.seed ? start(saved.state, true) : null
    return { session, saved }
  })
  const [sess, setSess] = useState(initial.session)
  const current = useRef(sess)
  const [saveStatus, setSaveStatus] = useState(initial.saved.kind)
  const observedSave = useRef<SaveVersion>(initial.saved)
  const conflict = useRef(false)
  const [saveConflict, setSaveConflict] = useState(false)

  const flagConflict = useCallback(() => {
    conflict.current = true
    setSaveConflict(true)
  }, [])

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === SAVE_KEY && event.newValue !== observedSave.current.raw) flagConflict()
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [flagConflict])

  const persistSave = useCallback((game: E.GameState | null) => {
    if (conflict.current) return 'conflict'
    const result = game ? writeSave(observedSave.current, game) : removeSave(observedSave.current)
    if (result.kind === 'committed') observedSave.current = result.version
    if (result.kind === 'conflict') flagConflict()
    return result.kind
  }, [flagConflict])

  useEffect(() => {
    if (initial.saved.kind !== 'invalid' || observedSave.current.raw !== initial.saved.raw) return
    rememberActiveRun(null)
    persistSave(null)
  }, [initial.saved, persistSave])

  // Commit from the action handler so storage and subsequent actions see the same engine state
  // immediately, independently of React's render and settlement playback.
  const commit = useCallback((next: Session | null, persist = false) => {
    if (persist && next?.autosave && persistSave(next.game) === 'committed') setSaveStatus('ready')
    rememberActiveRun(next?.autosave ? next.game.seed : null)
    current.current = next
    setSess(next)
  }, [persistSave])

  const update = useCallback((change: (session: Session) => Session) => {
    const previous = current.current
    if (!previous) return
    const next = change(previous)
    commit(next, next.lastError === null)
  }, [commit])

  const send = useCallback((make: (s: E.GameState) => E.GameAction) =>
    update((cur) => apply(cur, make(cur.game))), [update])

  const actions = useMemo(
    () => ({
      newGame: (professionId: string) => {
        const next = start(E.createGame(newSeed(), { professionId }), true)
        const saved = persistSave(next.game)
        if (saved === 'conflict') return
        if (saved === 'unavailable' && persistSave(null) === 'conflict') return
        setSaveStatus(saved === 'committed' ? 'ready' : 'empty')
        commit(next)
      },
      continueGame: () => {
        if (conflict.current) return
        const saved = readSave()
        if (hasSaveChanged(observedSave.current, saved)) {
          flagConflict()
          return
        }
        setSaveStatus(saved.kind)
        if (saved.kind === 'ready') commit(start(saved.state, true))
      },
      dismissSaveNotice: () => setSaveStatus('empty'),
      loadScenario: (id: ScenarioId) => commit(start(structuredClone(SCENARIOS.find((x) => x.id === id)!.fixture), false)),
      quit: () => commit(null),
      /**
       * Buy offer `index`. With `replaceAssetId` (board full) it is SELL_ASSET then BUY_OFFER, committed
       * only if BOTH succeed on the engine (API GAP: no atomic replace action).
       */
      buy: (index: number, replaceAssetId?: string) =>
        update((cur) => {
          const t = cur.game.turn
          if (!replaceAssetId) return apply(cur, { type: 'BUY_OFFER', turn: t, offerIndex: index })
          const sold = apply(cur, { type: 'SELL_ASSET', turn: t, uid: replaceAssetId })
          if (sold.lastError) return sold
          const bought = apply(sold, { type: 'BUY_OFFER', turn: t, offerIndex: index })
          return bought.lastError ? { ...cur, lastError: bought.lastError } : bought
        }),
      sell: (uid: string) => send((s) => ({ type: 'SELL_ASSET', turn: s.turn, uid })),
      move: (uid: string, toIndex: number) => send((s) => ({ type: 'MOVE_ASSET', turn: s.turn, uid, toIndex })),
      borrow: () => send((s) => ({ type: 'TAKE_LOAN', turn: s.turn, amount: E.availableActions(s).loan.step, requestId: requestId() })),
      repay: (loanId: string, amount: Money) => send((s) => ({ type: 'REPAY_LOAN', turn: s.turn, loanId, amount, requestId: requestId() })),
      reroll: () => send((s) => ({ type: 'REROLL_MARKET', turn: s.turn })),
      resolveEvent: (optionId: 'A' | 'B') => send((s) => ({ type: 'RESOLVE_EVENT', turn: s.turn, optionId })),
      settle: () => send((s) => ({ type: 'END_TURN', turn: s.turn })),
    }),
    [commit, flagConflict, persistSave, send, update],
  )

  const settledFrom = sess?.settledFrom
  const beforeSettlement = useMemo(() => settledFrom ? deriveView(settledFrom.game, null, settledFrom.log) : null, [settledFrom])
  const view = useMemo(() => sess ? deriveView(sess.game, sess.settledFrom?.game ?? null, sess.log) : null, [sess])
  /** Replace-mode buy preview (board full): engine dry-run, UI only asks. */
  const replacePreview = useCallback((index: number, assetId: string) => (sess ? offerView(sess.game, index, assetId) : null), [sess])
  return { state: sess?.game ?? null, view, beforeSettlement, actions, replacePreview, saveStatus, saveConflict, lastError: sess?.lastError ?? null }
}

export type GameActions = ReturnType<typeof useGame>['actions']
