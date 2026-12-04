/**
 * 引擎／前端契約（Engine–UI contract）。
 *
 * 此檔定義雙方共用的公開型別。引擎實作 `step(state, action) -> state`，
 * 前端只讀取狀態並送出行動，不在 UI 內複製規則。
 *
 * 變更本檔前必須通知引擎與前端負責人，不可單方面合併破壞性修改。
 */

/** 遊戲階段：老鼠賽跑中、已脫離（被動收入 > 支出）、或破產。 */
export type GamePhase = 'rat-race' | 'won' | 'bankrupt'

/**
 * 核心對局狀態占位型別。
 * 引擎 Agent 將在此擴充現金、收支、資產負債與事件等欄位。
 */
export interface GameState {
  /** 當前回合，從 0 起算。 */
  turn: number
  phase: GamePhase
}

/** 玩家或系統可送入 reducer 的行動占位型別。 */
export type GameAction = { type: 'noop' }
