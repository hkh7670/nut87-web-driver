import { describe, expect, it } from 'vitest'
import { NUT87_KEYS } from '../../config/nut87.ts'
import { INITIAL_KEY_TEST, LOG_LIMIT, TESTABLE_KEY_COUNT, keyTestReducer } from './keyTestLogic.ts'

const A = NUT87_KEYS.find((k) => k.label === 'A')!

describe('keyTestReducer', () => {
  it('tracks held and tested keys and logs how long a key was held', () => {
    const down = keyTestReducer(INITIAL_KEY_TEST, { type: 'down', code: 'KeyA', key: 'a', at: 100 })
    expect(down.held.has(A.value)).toBe(true)
    expect(down.tested.has(A.value)).toBe(true)

    const up = keyTestReducer(down, { type: 'up', code: 'KeyA', key: 'a', at: 185 })
    expect(up.held.has(A.value)).toBe(false)
    expect(up.tested.has(A.value)).toBe(true)
    expect(up.log[0]).toMatchObject({ code: 'KeyA', label: 'A', heldMs: 85 })
    expect(down.held.has(A.value)).toBe(true)
  })

  it('logs keys outside the NUT87 layout without marking any key', () => {
    const next = keyTestReducer(INITIAL_KEY_TEST, { type: 'down', code: 'F13', key: 'F13', at: 0 })
    expect(next.tested.size).toBe(0)
    expect(next.log[0]).toMatchObject({ code: 'F13', label: null })
  })

  it('ignores a key up without a key down and keeps the log bounded', () => {
    expect(keyTestReducer(INITIAL_KEY_TEST, { type: 'up', code: 'KeyA', key: 'a', at: 0 })).toBe(
      INITIAL_KEY_TEST,
    )
    const many = Array.from({ length: LOG_LIMIT + 5 }, (_, i) => i).reduce(
      (state, i) => keyTestReducer(state, { type: 'down', code: 'KeyA', key: 'a', at: i }),
      INITIAL_KEY_TEST,
    )
    expect(many.log).toHaveLength(LOG_LIMIT)
  })

  it('releases every held key on blur and clears everything on reset', () => {
    const down = keyTestReducer(INITIAL_KEY_TEST, { type: 'down', code: 'KeyA', key: 'a', at: 0 })
    expect(keyTestReducer(down, { type: 'releaseAll' }).held.size).toBe(0)
    expect(keyTestReducer(down, { type: 'reset' })).toEqual(INITIAL_KEY_TEST)
  })

  it('counts every key except Fn, which the keyboard handles itself', () => {
    expect(TESTABLE_KEY_COUNT).toBe(NUT87_KEYS.length - 1)
  })
})
