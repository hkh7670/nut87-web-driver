import { describe, expect, it } from 'vitest'
import { NUT87_KEYS } from '../../config/nut87.ts'
import { KEYCODES, type KeycodeItem } from '../../config/keycodes.ts'
import type { KeySlot } from '../../hid/codecs/keymap.ts'
import {
  assignToKeys,
  describeSlot,
  functionItems,
  isEditable,
  keycodeToAction,
  resetKeys,
  resetLayer,
} from './keyAssign.ts'

const empty = (): KeySlot[] => Array.from({ length: 128 }, () => null)
const keyA = NUT87_KEYS.find((k) => k.label === 'A')!
const keyD = NUT87_KEYS.find((k) => k.label === 'D')!
const item = (page: KeycodeItem['page'], value: number, extra: Partial<KeycodeItem> = {}): KeycodeItem => ({
  page,
  value,
  label: { ko: 'x', en: 'x' },
  ...extra,
})

describe('keycodeToAction', () => {
  it('converts every list page the same way the official encoder does', () => {
    expect(keycodeToAction(item('KEYBOARD', 5))).toEqual({ page: 'KEYBOARD', modifier: 0, code: 5 })
    expect(keycodeToAction(item('MOUSE', 255, { param1: 3 }))).toEqual({ page: 'MOUSE', kind: 3, value: 255 })
    expect(keycodeToAction(item('CONSUMER_KEY', 545))).toEqual({ page: 'CONSUMER', usage: 545 })
    expect(keycodeToAction(item('FUNC', 11))).toEqual({ page: 'FUNC', id: 11 })
    expect(keycodeToAction(item('FUNC_V2', 4096, { keyType: 2 }))).toEqual({ page: 'FUNC_V2', first: 4096, second: 0 })
    expect(keycodeToAction(item('FUNC_V2', 28682, { keyType: 1 }))).toEqual({ page: 'FUNC_V2', first: 0, second: 28682 })
  })
})

describe('describeSlot', () => {
  it('shows the physical key label when the slot is empty', () => {
    expect(describeSlot(null, keyA, 'en')).toEqual({ label: 'A', isRemapped: false })
  })

  it('shows the assigned key and marks it as remapped when it differs from the key', () => {
    expect(describeSlot({ page: 'KEYBOARD', modifier: 0, code: 5 }, keyA, 'en')).toEqual({ label: 'B', isRemapped: true })
    expect(describeSlot({ page: 'KEYBOARD', modifier: 0, code: keyA.hid }, keyA, 'en').isRemapped).toBe(false)
  })

  it('uses localized labels from the official tables', () => {
    expect(describeSlot({ page: 'CONSUMER', usage: 545 }, keyA, 'ko').label).toBe('검색')
    expect(describeSlot({ page: 'MOUSE', kind: 3, value: 255 }, keyA, 'en').label).toBe('Mouse scroll down')
    expect(describeSlot({ page: 'FUNC', id: 1 }, keyA, 'en').label).toBe('Restore Factory Settings')
  })

  it('gives short tags for macro and advanced keys', () => {
    expect(describeSlot({ page: 'MACRO', macroId: 0, mode: 0, repeat: 0 }, keyA, 'en').label).toBe('M1')
    expect(describeSlot({ page: 'MACRO', macroId: 0, mode: 0, repeat: 0 }, keyA, 'en', { 0: 'Hello' }).label).toBe('Hello')
    expect(describeSlot({ page: 'SOCD', mode: 1, codeA: 4, codeB: 7 }, keyA, 'en').label).toBe('SOCD')
  })
})

describe('assignToKeys / resetKeys / resetLayer', () => {
  it('assigns an action to the selected slots without touching the others', () => {
    const before = empty()
    const after = assignToKeys(before, [keyA.value, keyD.value], { page: 'KEYBOARD', modifier: 0, code: 5 })

    expect(after[keyA.value]).toEqual({ page: 'KEYBOARD', modifier: 0, code: 5 })
    expect(after[keyD.value]).toEqual({ page: 'KEYBOARD', modifier: 0, code: 5 })
    expect(after.filter(Boolean)).toHaveLength(2)
    expect(before.every((slot) => slot === null)).toBe(true)
  })

  it('resets both keys of a SOCD pair, like the official context menu', () => {
    const socd = { page: 'SOCD', mode: 1, codeA: keyA.hid, codeB: keyD.hid } as const
    const slots = assignToKeys(assignToKeys(empty(), [keyA.value], socd), [keyD.value], socd)

    const after = resetKeys(slots, [keyA.value])

    expect(after[keyA.value]).toBeNull()
    expect(after[keyD.value]).toBeNull()
  })

  it('clears every layout key of a layer but keeps slots outside the layout', () => {
    const outside = 127
    const slots = assignToKeys(empty(), [keyA.value, outside], { page: 'KEYBOARD', modifier: 0, code: 5 })

    const after = resetLayer(slots)

    expect(after[keyA.value]).toBeNull()
    expect(after[outside]).toEqual({ page: 'KEYBOARD', modifier: 0, code: 5 })
  })
})

describe('functionItems / isEditable', () => {
  it('lists only the functions found in the default Fn matrix for the firmware frame version', () => {
    expect(functionItems(0, [1, 11]).map((i) => i.value)).toEqual([1, 11])
    expect(functionItems(0, []).length).toBe(0)
    expect(functionItems(1, [4096]).every((i) => i.page === 'FUNC_V2')).toBe(true)
    expect(KEYCODES.func.length).toBeGreaterThan(100)
  })

  it('locks F1-F12 on the Fn layer only', () => {
    expect(isEditable('fn', 1)).toBe(false)
    expect(isEditable('base', 1)).toBe(true)
    expect(isEditable('fn', keyA.value)).toBe(true)
  })
})
