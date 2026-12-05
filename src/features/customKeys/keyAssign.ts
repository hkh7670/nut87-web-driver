import { KEYCODES, type KeycodeItem } from '../../config/keycodes.ts'
import { NUT87_FEATURES, NUT87_KEYS, type KeyDef } from '../../config/nut87.ts'
import type { KeyAction, KeySlot } from '../../hid/codecs/keymap.ts'
import type { KeymapLayer } from '../../hid/nut87Client.ts'
import type { Language } from '../../i18n/index.ts'

/** 목록에서 고른 항목을 키 동작으로 바꾼다 (공식 인코더 Sq와 같은 규칙) */
export function keycodeToAction(item: KeycodeItem): KeyAction {
  switch (item.page) {
    case 'KEYBOARD':
      return { page: 'KEYBOARD', modifier: 0, code: item.value }
    case 'MOUSE':
      return { page: 'MOUSE', kind: item.param1 ?? 1, value: item.value }
    case 'CONSUMER_KEY':
      return { page: 'CONSUMER', usage: item.value }
    case 'FUNC':
      return { page: 'FUNC', id: item.value }
    case 'FUNC_V2':
      return item.keyType === 2
        ? { page: 'FUNC_V2', first: item.value, second: 0 }
        : { page: 'FUNC_V2', first: 0, second: item.value }
  }
}

const byValue = (items: readonly KeycodeItem[]) => new Map(items.map((item) => [item.value, item]))
const KEYBOARD_ITEMS = byValue([...KEYCODES.basic, ...KEYCODES.extend])
const CONSUMER_ITEMS = byValue(KEYCODES.special.filter((item) => item.page === 'CONSUMER_KEY'))
const MOUSE_ITEMS = KEYCODES.special.filter((item) => item.page === 'MOUSE')
const FUNC_ITEMS = byValue(KEYCODES.func)
const FUNC_V2_ITEMS = byValue(KEYCODES.funcV2)

const hex = (value: number) => `0x${value.toString(16).toUpperCase()}`

export interface SlotDescription {
  label: string
  /** 물리 키의 기본 동작과 다른 것이 지정되어 있는지 */
  isRemapped: boolean
}

/** 키 위에 보여 줄 이름. 비어 있으면 물리 키 이름을 쓴다. 매크로는 브라우저에 저장한 이름이 있으면 그 이름을 쓴다. */
export function describeSlot(
  slot: KeySlot,
  key: KeyDef,
  language: Language,
  macroNames: Readonly<Record<number, string>> = {},
): SlotDescription {
  if (!slot) return { label: key.label, isRemapped: false }
  const remapped = (label: string): SlotDescription => ({ label, isRemapped: true })
  switch (slot.page) {
    case 'KEYBOARD': {
      if (slot.modifier === 0 && slot.code === key.hid) return { label: key.label, isRemapped: false }
      return remapped(KEYBOARD_ITEMS.get(slot.code)?.label[language] ?? hex(slot.code))
    }
    case 'CONSUMER':
      return remapped(CONSUMER_ITEMS.get(slot.usage)?.label[language] ?? hex(slot.usage))
    case 'MOUSE': {
      const item = MOUSE_ITEMS.find((m) => (m.param1 ?? 1) === slot.kind && m.value === slot.value)
      return remapped(item?.label[language] ?? `Mouse ${slot.value}`)
    }
    case 'FUNC':
      return remapped(FUNC_ITEMS.get(slot.id)?.label[language] ?? `Fn ${slot.id}`)
    case 'FUNC_V2': {
      const id = slot.first || slot.second
      return remapped(FUNC_V2_ITEMS.get(id)?.label[language] ?? `Fn ${id}`)
    }
    case 'MACRO':
      return remapped(macroNames[slot.macroId] ?? `M${slot.macroId + 1}`)
    case 'RAW':
      return remapped(slot.bytes.map((b) => b.toString(16).padStart(2, '0')).join(' '))
    default:
      return remapped(slot.page)
  }
}

export function assignToKeys(slots: readonly KeySlot[], values: readonly number[], action: KeyAction): KeySlot[] {
  const targets = new Set(values)
  return slots.map((slot, value) => (targets.has(value) ? action : slot))
}

/**
 * 키를 기본 동작(0)으로 되돌린다. SOCD 키는 짝을 이루는 두 키를 함께 되돌린다 (공식 우클릭 메뉴와 같다).
 */
export function resetKeys(slots: readonly KeySlot[], values: readonly number[]): KeySlot[] {
  const targets = new Set(values)
  values.forEach((value) => {
    const slot = slots[value]
    if (slot?.page !== 'SOCD') return
    NUT87_KEYS.filter((key) => key.hid === slot.codeA || key.hid === slot.codeB).forEach((key) => targets.add(key.value))
  })
  return slots.map((slot, value) => (targets.has(value) ? null : slot))
}

const LAYOUT_VALUES = NUT87_KEYS.map((key) => key.value)

/** 레이어의 모든 레이아웃 키를 되돌린다. 레이아웃 밖 슬롯은 읽은 값을 보존한다. */
export function resetLayer(slots: readonly KeySlot[]): KeySlot[] {
  return resetKeys(slots, LAYOUT_VALUES)
}

/** 기능 탭 항목: 펌웨어 기본 Fn 매트릭스에 있는 기능만 보여 준다 (공식 규칙) */
export function functionItems(frameVersion: number, functionIds: readonly number[]): KeycodeItem[] {
  const ids = new Set(functionIds)
  const table = frameVersion === 1 ? KEYCODES.funcV2 : KEYCODES.func
  return table.filter((item) => item.value > 0 && ids.has(item.value))
}

const FN_LOCKED: ReadonlySet<number> = new Set(NUT87_FEATURES.fnDisabledKeyValues)

export function isEditable(layer: KeymapLayer, value: number): boolean {
  return layer === 'base' || !FN_LOCKED.has(value)
}
