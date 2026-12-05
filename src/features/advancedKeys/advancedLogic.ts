import { KEYCODES, type KeycodeItem } from '../../config/keycodes.ts'
import { FN_HID, FN_KEY_VALUE, NUT87_KEYS, type KeyDef } from '../../config/nut87.ts'
import type { KeyAction, KeySlot } from '../../hid/codecs/keymap.ts'
import { assignToKeys, resetKeys } from '../customKeys/keyAssign.ts'

export type AdvancedKind = 'SOCD' | 'MT' | 'TGL' | 'CB'
export const ADVANCED_KINDS: readonly AdvancedKind[] = ['SOCD', 'MT', 'TGL', 'CB']

/** 공식: 설정 파일 하나에 고급 키 최대 40개 (SOCD 짝은 1개로 센다) */
export const ADVANCED_LIMIT = 40

/** 공식 SOCD 모드 값과 화면 순서: 마지막 입력 우선, 키 1 우선, 키 2 우선, 둘 다 누르면 입력 없음 */
export const SOCD_MODES = [3, 1, 2, 4] as const
export const DEFAULT_SOCD_MODE = 3

/** MT 길게 누름 판정 시간(ms). 키보드에는 10ms 단위로 저장한다. */
export const MT_TIME = { min: 10, max: 1000, step: 10, default: 400 } as const

/** CB 핫키로 쓸 수 있는 수정 키 (공식 목록과 같다) */
const CB_MODIFIER_NAMES = [
  'L-Ctrl',
  'R-Ctrl',
  'L-Shift',
  'R-Shift',
  'L-Alt',
  'R-Alt',
  'L-Win',
  'R-Win',
]

/** MT/TGL에서 고를 수 있는 키: 기본 + 확장 목록, Fn 제외 (공식과 같다) */
export const ADVANCED_KEY_ITEMS: readonly KeycodeItem[] = [
  ...KEYCODES.basic,
  ...KEYCODES.extend,
].filter((item) => item.page === 'KEYBOARD' && item.value !== FN_HID)
export const CB_MODIFIER_ITEMS = ADVANCED_KEY_ITEMS.filter((item) =>
  CB_MODIFIER_NAMES.includes(item.label.en),
)
export const CB_REGULAR_ITEMS = ADVANCED_KEY_ITEMS.filter(
  (item) => !CB_MODIFIER_ITEMS.includes(item),
)

const ADVANCED_PAGES: ReadonlySet<string> = new Set(ADVANCED_KINDS)

export function isAdvanced(slot: KeySlot): slot is Extract<KeyAction, { page: AdvancedKind }> {
  return slot !== null && ADVANCED_PAGES.has(slot.page)
}

export function canBindAdvanced(key: KeyDef): boolean {
  return key.value !== FN_KEY_VALUE
}

export function countAdvanced(slots: readonly KeySlot[]): number {
  const socdPairs = new Set<string>()
  return NUT87_KEYS.reduce((count, key) => {
    const slot = slots[key.value]
    if (!isAdvanced(slot)) return count
    if (slot.page !== 'SOCD') return count + 1
    const pair = `${slot.mode}-${slot.codeA}-${slot.codeB}`
    if (socdPairs.has(pair)) return count
    socdPairs.add(pair)
    return count + 1
  }, 0)
}

export function findSocdPartner(slots: readonly KeySlot[], key: KeyDef): KeyDef | null {
  const slot = slots[key.value]
  if (slot?.page !== 'SOCD') return null
  const partnerHid = slot.codeA === key.hid ? slot.codeB : slot.codeA
  return NUT87_KEYS.find((k) => k.hid === partnerHid && k.value !== key.value) ?? null
}

/** 키에 고급 키를 지정한다. 원래 SOCD였다면 짝도 함께 되돌린다. */
export function assignAdvanced(
  slots: readonly KeySlot[],
  key: KeyDef,
  action: KeyAction,
): KeySlot[] {
  return assignToKeys(resetKeys(slots, [key.value]), [key.value], action)
}

/** 두 키에 같은 SOCD 동작을 쓴다 (공식: param2/param3 = 두 키의 HID 코드). 이전 짝은 되돌린다. */
export function assignSocd(
  slots: readonly KeySlot[],
  first: KeyDef,
  second: KeyDef,
  mode: number,
): KeySlot[] {
  const action: KeyAction = { page: 'SOCD', mode, codeA: first.hid, codeB: second.hid }
  return assignToKeys(
    resetKeys(slots, [first.value, second.value]),
    [first.value, second.value],
    action,
  )
}

export function mtTimeTens(ms: number): number {
  return Math.round(Math.min(Math.max(ms, MT_TIME.min), MT_TIME.max) / 10)
}
