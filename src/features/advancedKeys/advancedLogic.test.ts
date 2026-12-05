import { describe, expect, it } from 'vitest'
import { NUT87_KEYS } from '../../config/nut87.ts'
import type { KeySlot } from '../../hid/codecs/keymap.ts'
import {
  ADVANCED_LIMIT,
  assignAdvanced,
  assignSocd,
  canBindAdvanced,
  countAdvanced,
  findSocdPartner,
  mtTimeTens,
} from './advancedLogic.ts'

const key = (label: string) => NUT87_KEYS.find((k) => k.label === label)!
const empty = (): KeySlot[] => Array.from({ length: 128 }, () => null)
const A = key('A')
const D = key('D')
const W = key('W')

describe('assignSocd', () => {
  it('writes the same SOCD action to both keys using their HID codes', () => {
    const slots = assignSocd(empty(), A, D, 3)
    const expected = { page: 'SOCD', mode: 3, codeA: A.hid, codeB: D.hid }
    expect(slots[A.value]).toEqual(expected)
    expect(slots[D.value]).toEqual(expected)
  })

  it('clears the old partner when a key joins a new pair', () => {
    const first = assignSocd(empty(), A, D, 3)
    const next = assignSocd(first, A, W, 1)
    expect(next[D.value]).toBeNull()
    expect(next[W.value]).toEqual({ page: 'SOCD', mode: 1, codeA: A.hid, codeB: W.hid })
  })
})

describe('assignAdvanced', () => {
  it('replaces a SOCD key and clears its partner', () => {
    const slots = assignAdvanced(assignSocd(empty(), A, D, 3), A, { page: 'TGL', code: A.hid })
    expect(slots[A.value]).toEqual({ page: 'TGL', code: A.hid })
    expect(slots[D.value]).toBeNull()
  })
})

describe('countAdvanced', () => {
  it('counts a SOCD pair once, like the official driver', () => {
    const slots = assignAdvanced(assignSocd(empty(), A, D, 3), W, { page: 'TGL', code: W.hid })
    expect(countAdvanced(slots)).toBe(2)
  })

  it('ignores ordinary keys and macros', () => {
    const slots = empty()
    slots[A.value] = { page: 'KEYBOARD', modifier: 0, code: 5 }
    slots[D.value] = { page: 'MACRO', macroId: 0, mode: 0, repeat: 0 }
    expect(countAdvanced(slots)).toBe(0)
    expect(ADVANCED_LIMIT).toBe(40)
  })
})

describe('findSocdPartner', () => {
  it('finds the other key of a pair', () => {
    const slots = assignSocd(empty(), A, D, 3)
    expect(findSocdPartner(slots, D)?.label).toBe('A')
    expect(findSocdPartner(empty(), D)).toBeNull()
  })
})

describe('helpers', () => {
  it('stores MT hold time in 10 ms units within 10–1000 ms', () => {
    expect(mtTimeTens(400)).toBe(40)
    expect(mtTimeTens(5)).toBe(1)
    expect(mtTimeTens(5000)).toBe(100)
  })

  it('does not allow advanced keys on the Fn key', () => {
    expect(canBindAdvanced(A)).toBe(true)
    expect(canBindAdvanced(key('Fn'))).toBe(false)
  })
})
