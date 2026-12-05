import { FN_KEY_VALUE, NUT87_KEYS, type KeyDef } from '../../config/nut87.ts'

/** 최근 입력 기록에 남길 개수 */
export const LOG_LIMIT = 30

/** Fn은 키보드 안에서 처리되어 컴퓨터로 입력이 오지 않는다 */
export const TESTABLE_KEY_COUNT = NUT87_KEYS.filter((k) => k.value !== FN_KEY_VALUE).length

const KEY_BY_CODE: ReadonlyMap<string, KeyDef> = new Map(
  NUT87_KEYS.filter((k) => k.code !== null).map((k) => [k.code!, k]),
)

export interface KeyLogEntry {
  id: number
  code: string
  key: string
  /** NUT87 배열에 없는 키면 null */
  label: string | null
  /** 아직 누르고 있으면 null */
  heldMs: number | null
}

export interface KeyTestState {
  /** 지금 누르고 있는 키: 키 value → 누른 시각과 기록 id */
  held: ReadonlyMap<number, { downAt: number; entryId: number }>
  /** 한 번이라도 입력된 키 value */
  tested: ReadonlySet<number>
  /** 최근 입력이 앞에 온다 */
  log: readonly KeyLogEntry[]
  nextId: number
}

export type KeyTestAction =
  | { type: 'down' | 'up'; code: string; key: string; at: number }
  | { type: 'releaseAll' }
  | { type: 'reset' }

export const INITIAL_KEY_TEST: KeyTestState = {
  held: new Map(),
  tested: new Set(),
  log: [],
  nextId: 1,
}

export function keyTestReducer(state: KeyTestState, action: KeyTestAction): KeyTestState {
  switch (action.type) {
    case 'reset':
      return INITIAL_KEY_TEST
    case 'releaseAll':
      return state.held.size === 0 ? state : { ...state, held: new Map() }
    case 'down':
      return pressKey(state, action.code, action.key, action.at)
    case 'up':
      return releaseKey(state, action.code, action.at)
  }
}

function pressKey(state: KeyTestState, code: string, key: string, at: number): KeyTestState {
  const def = KEY_BY_CODE.get(code)
  const entry: KeyLogEntry = {
    id: state.nextId,
    code,
    key,
    label: def?.label ?? null,
    heldMs: null,
  }
  const log = [entry, ...state.log].slice(0, LOG_LIMIT)
  if (!def) return { ...state, log, nextId: state.nextId + 1 }
  return {
    held: new Map(state.held).set(def.value, { downAt: at, entryId: entry.id }),
    tested: new Set(state.tested).add(def.value),
    log,
    nextId: state.nextId + 1,
  }
}

function releaseKey(state: KeyTestState, code: string, at: number): KeyTestState {
  const def = KEY_BY_CODE.get(code)
  const press = def && state.held.get(def.value)
  if (!def || !press) return state
  const held = new Map(state.held)
  held.delete(def.value)
  const log = state.log.map((entry) =>
    entry.id === press.entryId ? { ...entry, heldMs: Math.round(at - press.downAt) } : entry,
  )
  return { ...state, held, log }
}
