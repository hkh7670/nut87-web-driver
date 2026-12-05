import { describe, expect, it } from 'vitest'
import { actionLabel, parseMacroFile, toMacroFile } from './macroFile.ts'

const officialFile = {
  timestamp: 1733300000000,
  id: 3,
  name: 'Copy',
  actions: [
    { name: 'A', text: '', value: 4, isPress: true, delay: 10, actionType: 3 },
    { name: 'Left mouse button', text: 'mouse_text1', value: 1, isPress: false, delay: 0, actionType: 1 },
  ],
}

describe('macro file', () => {
  it('reads the official export format', () => {
    expect(parseMacroFile(JSON.stringify(officialFile))).toEqual({
      name: 'Copy',
      actions: [
        { kind: 'key', code: 4, isPress: true, delay: 10 },
        { kind: 'mouse', code: 1, isPress: false, delay: 0 },
      ],
    })
  })

  it('round-trips through the export format', () => {
    const exported = toMacroFile({ macroId: 3, name: 'Copy', actions: parseMacroFile(JSON.stringify(officialFile)).actions }, 'en')
    expect(parseMacroFile(JSON.stringify(exported)).actions).toHaveLength(2)
    expect(exported).toMatchObject({ id: 3, name: 'Copy', actions: [{ name: 'A', actionType: 3 }, { actionType: 1 }] })
  })

  it('rejects files that are not macros', () => {
    expect(() => parseMacroFile('{"name": 1}')).toThrow()
    expect(() => parseMacroFile('not json')).toThrow()
    expect(() => parseMacroFile(JSON.stringify({ ...officialFile, actions: [{ value: 999, isPress: true, delay: 1, actionType: 3, name: 'x' }] }))).toThrow()
  })

  it('names key and mouse actions', () => {
    expect(actionLabel({ kind: 'key', code: 4, isPress: true, delay: 0 }, 'ko')).toBe('A')
    expect(actionLabel({ kind: 'mouse', code: 1, isPress: true, delay: 0 }, 'ko')).toBe('마우스 왼쪽 버튼')
    expect(actionLabel({ kind: 'key', code: 0xfe, isPress: true, delay: 0 }, 'en')).toBe('0xFE')
  })
})
