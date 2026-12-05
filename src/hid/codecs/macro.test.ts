import { describe, expect, it } from 'vitest'
import {
  decodeMacroActions,
  decodeMacroCount,
  decodeMacroOffsets,
  encodeMacros,
  type DeviceMacro,
} from './macro.ts'

const macros: DeviceMacro[] = [
  {
    macroId: 0,
    actions: [
      { kind: 'key', code: 4, isPress: true, delay: 10 },
      { kind: 'key', code: 4, isPress: false, delay: 0 },
    ],
  },
  { macroId: 2, actions: [{ kind: 'mouse', code: 1, isPress: true, delay: 300 }] },
  { macroId: 3, actions: [] },
]

describe('encodeMacros', () => {
  it('builds a pointer table that starts at 400 and skips empty macros', () => {
    const { table, blobs } = encodeMacros(macros)
    const pointer = (id: number) => new DataView(table.buffer).getUint32(id * 4, true)

    expect(table).toHaveLength(400)
    expect(pointer(0)).toBe(400)
    expect(pointer(1)).toBe(0)
    expect(pointer(2)).toBe(400 + 12)
    expect(pointer(3)).toBe(0)
    expect(blobs).toHaveLength(12 + 8)
  })

  it('encodes count*2, delays and flags per action', () => {
    const { blobs } = encodeMacros(macros)

    expect([...blobs.slice(0, 12)]).toEqual([4, 0, 0, 0, 10, 0, 4, 0xb0, 0, 0, 4, 0x30])
    expect([...blobs.slice(12, 20)]).toEqual([2, 0, 0, 0, 0x2c, 0x01, 1, 0x90])
  })

  it('rejects macro ids outside 0-99', () => {
    expect(() => encodeMacros([{ macroId: 100, actions: [] }])).toThrow(RangeError)
  })
})

describe('macro decoding', () => {
  it('reads non-zero offsets from the pointer table', () => {
    const { table } = encodeMacros(macros)

    expect(decodeMacroOffsets(table)).toEqual([
      { macroId: 0, offset: 400 },
      { macroId: 2, offset: 412 },
    ])
  })

  it('reads the action count from the 4-byte block header', () => {
    expect(decodeMacroCount(new Uint8Array([4, 0, 0, 0]))).toBe(2)
  })

  it('decodes actions back to the original model', () => {
    const { blobs } = encodeMacros(macros)

    expect(decodeMacroActions(blobs.slice(4, 12))).toEqual(macros[0].actions)
    expect(decodeMacroActions(blobs.slice(16, 20))).toEqual(macros[1].actions)
  })
})

describe('macro validation', () => {
  it('treats action type 2 as a mouse action like the official driver', () => {
    expect(decodeMacroActions(new Uint8Array([0, 0, 1, 0xa0]))[0].kind).toBe('mouse')
  })

  it('rejects two macros with the same id', () => {
    const one = { macroId: 3, actions: [{ kind: 'key' as const, code: 4, isPress: true, delay: 0 }] }
    expect(() => encodeMacros([one, one])).toThrow(RangeError)
  })
})
