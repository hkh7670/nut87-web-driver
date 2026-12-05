import { describe, expect, it } from 'vitest'
import { collectFunctionIds, decodeKeyAction, decodeKeymap, encodeKeyAction, encodeKeymap, type KeyAction } from './keymap.ts'

const cases: [string, KeyAction, number[]][] = [
  ['keyboard', { page: 'KEYBOARD', modifier: 0, code: 0x04 }, [2, 0, 4, 0]],
  ['mouse button', { page: 'MOUSE', kind: 1, value: 2 }, [1, 1, 2, 0]],
  ['mouse wheel', { page: 'MOUSE', kind: 3, value: 255 }, [1, 3, 255, 0]],
  ['consumer', { page: 'CONSUMER', usage: 0x0192 }, [3, 0x92, 0x01, 0]],
  ['macro', { page: 'MACRO', macroId: 4, mode: 1, repeat: 3 }, [6, 4, 1, 3]],
  ['combo', { page: 'CB', modifier1: 224, modifier2: 225, code: 4 }, [7, 224, 225, 4]],
  ['mod-tap', { page: 'MT', holdCode: 224, tapCode: 4, timeTens: 40 }, [9, 224, 4, 40]],
  ['toggle', { page: 'TGL', code: 4 }, [10, 4, 0, 0]],
  ['socd', { page: 'SOCD', mode: 3, codeA: 4, codeB: 7 }, [11, 3, 4, 7]],
  ['function', { page: 'FUNC', id: 0x010203 }, [13, 1, 2, 3]],
  ['function v2', { page: 'FUNC_V2', first: 0x3001, second: 0x7002 }, [0xb0, 0x01, 0x70, 0x02]],
  ['unknown page kept raw', { page: 'RAW', bytes: [8, 5, 0, 0] }, [8, 5, 0, 0]],
]

describe('key action codec', () => {
  it.each(cases)('encodes %s', (_name, action, bytes) => {
    expect(encodeKeyAction(action)).toEqual(bytes)
  })

  it.each(cases)('decodes %s', (_name, action, bytes) => {
    expect(decodeKeyAction(bytes)).toEqual(action)
  })

  it('decodes an all-zero slot as the firmware default', () => {
    expect(decodeKeyAction([0, 0, 0, 0])).toBeNull()
  })

  it('encodes the firmware default as zeros', () => {
    expect(encodeKeyAction(null)).toEqual([0, 0, 0, 0])
  })
})

describe('keymap codec', () => {
  it('maps 128 four-byte slots to actions by key index', () => {
    const bytes = new Uint8Array(512)
    bytes.set([2, 0, 0x29, 0], 0 * 4)
    bytes.set([3, 0xe9, 0, 0], 99 * 4)

    const keymap = decodeKeymap(bytes)

    expect(keymap).toHaveLength(128)
    expect(keymap[0]).toEqual({ page: 'KEYBOARD', modifier: 0, code: 0x29 })
    expect(keymap[99]).toEqual({ page: 'CONSUMER', usage: 0xe9 })
    expect(keymap[1]).toBeNull()
  })

  it('round-trips a keymap', () => {
    const bytes = new Uint8Array(512)
    bytes.set([9, 224, 4, 40], 10 * 4)
    bytes.set([0x81, 0x02, 0x00, 0x05], 127 * 4)

    expect([...encodeKeymap(decodeKeymap(bytes))]).toEqual([...bytes])
  })
})

describe('keymap lossless round trip', () => {
  it('keeps bytes that the typed form cannot express as RAW', () => {
    expect(decodeKeyAction([2, 0, 4, 9])).toEqual({ page: 'RAW', bytes: [2, 0, 4, 9] })
    expect(decodeKeyAction([0, 1, 0, 0])).toEqual({ page: 'RAW', bytes: [0, 1, 0, 0] })
    expect(encodeKeyAction(decodeKeyAction([10, 5, 7, 0]))).toEqual([10, 5, 7, 0])
  })

  it('refuses to encode a keymap that does not have exactly 128 slots', () => {
    expect(() => encodeKeymap([null])).toThrow(RangeError)
  })

  it('refuses values that do not fit in a byte', () => {
    expect(() => encodeKeyAction({ page: 'KEYBOARD', modifier: 0, code: 300 })).toThrow(RangeError)
  })
})

describe('collectFunctionIds', () => {
  const slots = [
    { page: 'FUNC', id: 11 },
    { page: 'FUNC_V2', first: 4096, second: 0 },
    null,
  ] as const

  it('collects FUNC_V2 ids only on frameVersion 1 firmware, like the official driver', () => {
    expect(collectFunctionIds([...slots], 0)).toEqual([11])
    expect(collectFunctionIds([...slots], 1)).toEqual([11, 4096])
  })
})
