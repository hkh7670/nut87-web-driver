import { MACRO_SLOT_COUNT, type MacroAction } from '../../hid/codecs/macro.ts'

/** 공식과 같은 동작 간 대기 시간 범위(ms) */
export const DELAY_LIMITS = { min: 5, max: 60_000 } as const
/** 마지막 동작이 아닌 동작에 새로 붙이는 기본 대기 시간(ms) */
export const DEFAULT_ACTION_DELAY = 10
const MACRO_HEADER_BYTES = 4
const ACTION_BYTES = 4

/** 화면에서 편집하는 매크로. 이름은 키보드에 저장되지 않아 브라우저에 따로 보관한다. */
export interface EditableMacro {
  macroId: number
  name: string
  actions: readonly MacroAction[]
}

export type InsertPosition = 'above' | 'below'

export type IntervalSetting = { mode: 'record' } | { mode: 'none' } | { mode: 'fixed'; interval: number }

export interface RecordedEvent {
  code: number
  isPress: boolean
  /** 이벤트 시각(ms) */
  time: number
}

export const clampDelay = (delay: number): number =>
  Math.min(Math.max(Math.round(delay), DELAY_LIMITS.min), DELAY_LIMITS.max)

export const defaultMacroName = (macroId: number): string => `M${macroId + 1}`

export function nextFreeMacroId(macros: readonly EditableMacro[]): number | null {
  const used = new Set(macros.map((m) => m.macroId))
  for (let id = 0; id < MACRO_SLOT_COUNT; id++) if (!used.has(id)) return id
  return null
}

/** 키보드에 쓸 매크로 블록 크기(헤더 + 동작)가 매크로 공간 안에 들어가는지 (비어 있는 매크로는 쓰지 않는다) */
export function fitsMacroSpace(macros: readonly EditableMacro[], spaceSize: number): boolean {
  return macroBytes(macros) <= spaceSize
}

/** 키보드 매크로 공간에서 차지하는 바이트 수 */
export function macroBytes(macros: readonly Pick<EditableMacro, 'actions'>[]): number {
  return macros
    .filter((m) => m.actions.length > 0)
    .reduce((sum, m) => sum + MACRO_HEADER_BYTES + m.actions.length * ACTION_BYTES, 0)
}

/** 선택한 동작의 위/아래(선택이 없으면 끝)에 동작들을 넣은 새 목록 */
export function insertActions(
  actions: readonly MacroAction[],
  selectedIndex: number | null,
  position: InsertPosition,
  added: readonly MacroAction[],
): MacroAction[] {
  const at = selectedIndex === null ? actions.length : position === 'above' ? selectedIndex : selectedIndex + 1
  return [...actions.slice(0, at), ...added, ...actions.slice(at)]
}

/** 동작을 offset만큼 옮긴 새 목록. 범위를 벗어나면 원래 목록을 그대로 돌려준다. */
export function moveAction(actions: readonly MacroAction[], index: number, offset: number): readonly MacroAction[] {
  const target = index + offset
  if (index < 0 || index >= actions.length || target < 0 || target >= actions.length) return actions
  const next = [...actions]
  const [moved] = next.splice(index, 1)
  next.splice(target, 0, moved)
  return next
}

export const removeAction = (actions: readonly MacroAction[], index: number): MacroAction[] =>
  actions.filter((_, i) => i !== index)

/**
 * 녹화한 키 이벤트를 매크로 동작으로 바꾼다 (공식 녹화와 같은 규칙).
 * - record: 다음 이벤트까지 실제 걸린 시간, none: 5ms, fixed: 정한 간격
 * - 마지막 동작은 대기 시간 0
 */
export function recordedToActions(events: readonly RecordedEvent[], setting: IntervalSetting): MacroAction[] {
  return events.map((event, index) => {
    const next = events[index + 1]
    const delay = !next ? 0 : intervalDelay(setting, next.time - event.time)
    return { kind: 'key', code: event.code, isPress: event.isPress, delay }
  })
}

function intervalDelay(setting: IntervalSetting, gap: number): number {
  switch (setting.mode) {
    case 'record':
      return clampDelay(gap)
    case 'none':
      return DELAY_LIMITS.min
    case 'fixed':
      return clampDelay(setting.interval)
  }
}

/** 키 하나(또는 마우스 버튼 하나)를 누르고 떼는 두 동작 */
export const pressAndRelease = (kind: MacroAction['kind'], code: number): MacroAction[] => [
  { kind, code, isPress: true, delay: DEFAULT_ACTION_DELAY },
  { kind, code, isPress: false, delay: DEFAULT_ACTION_DELAY },
]
