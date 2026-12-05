import { describe, expect, it } from 'vitest'
import type { MacroAction } from '../../hid/codecs/macro.ts'
import {
  DELAY_LIMITS,
  type EditableMacro,
  fitsMacroSpace,
  insertActions,
  moveAction,
  nextFreeMacroId,
  recordedToActions,
  removeAction,
} from './macroLogic.ts'

const key = (code: number, isPress: boolean, delay = 10): MacroAction => ({ kind: 'key', code, isPress, delay })
const macro = (macroId: number, actions: MacroAction[] = []): EditableMacro => ({ macroId, name: `M${macroId + 1}`, actions })

describe('nextFreeMacroId', () => {
  it('returns the smallest unused id', () => {
    expect(nextFreeMacroId([macro(0), macro(2)])).toBe(1)
  })

  it('returns null when all 100 ids are used', () => {
    expect(nextFreeMacroId(Array.from({ length: 100 }, (_, i) => macro(i)))).toBeNull()
  })
})

describe('fitsMacroSpace', () => {
  it('counts a 4-byte header plus 4 bytes per action for each macro', () => {
    const macros = [macro(0, [key(4, true), key(4, false)])]
    expect(fitsMacroSpace(macros, 12)).toBe(true)
    expect(fitsMacroSpace(macros, 11)).toBe(false)
  })
})

describe('insertActions', () => {
  const base = [key(4, true), key(4, false)]

  it('appends when no action is selected', () => {
    expect(insertActions(base, null, 'above', [key(5, true)]).map((a) => a.code)).toEqual([4, 4, 5])
  })

  it('inserts above or below the selected action', () => {
    expect(insertActions(base, 1, 'above', [key(5, true)]).map((a) => a.code)).toEqual([4, 5, 4])
    expect(insertActions(base, 0, 'below', [key(5, true)]).map((a) => a.code)).toEqual([4, 5, 4])
  })
})

describe('moveAction / removeAction', () => {
  const base = [key(1, true), key(2, true), key(3, true)]

  it('moves an action without changing the original list', () => {
    expect(moveAction(base, 0, 1).map((a) => a.code)).toEqual([2, 1, 3])
    expect(moveAction(base, 0, -1)).toBe(base)
    expect(base.map((a) => a.code)).toEqual([1, 2, 3])
  })

  it('removes an action', () => {
    expect(removeAction(base, 1).map((a) => a.code)).toEqual([1, 3])
  })
})

describe('recordedToActions', () => {
  const events = [
    { code: 4, isPress: true, time: 1000 },
    { code: 4, isPress: false, time: 1120 },
    { code: 5, isPress: true, time: 1121 },
    { code: 5, isPress: false, time: 1300 },
  ]

  it('keeps the real gaps (at least 5 ms) and ends with 0 when recording intervals', () => {
    expect(recordedToActions(events, { mode: 'record' }).map((a) => a.delay)).toEqual([120, 5, 179, 0])
  })

  it('uses 5 ms when intervals are not recorded', () => {
    expect(recordedToActions(events, { mode: 'none' }).map((a) => a.delay)).toEqual([5, 5, 5, 0])
  })

  it('uses the fixed interval, clamped to the allowed range', () => {
    expect(recordedToActions(events, { mode: 'fixed', interval: 30 }).map((a) => a.delay)).toEqual([30, 30, 30, 0])
    expect(recordedToActions(events, { mode: 'fixed', interval: 1 })[0].delay).toBe(DELAY_LIMITS.min)
  })

  it('caps long gaps at the maximum delay', () => {
    const slow = [events[0], { ...events[1], time: 1000 + 120_000 }]
    expect(recordedToActions(slow, { mode: 'record' })[0].delay).toBe(DELAY_LIMITS.max)
  })
})
