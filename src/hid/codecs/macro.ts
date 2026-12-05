import { assertU16, byteValues, u16le, u32le } from './bytes.ts'

export const MACRO_SLOT_COUNT = 100
export const MACRO_TABLE_SIZE = MACRO_SLOT_COUNT * 4
const MACRO_BLOCK_HEADER_SIZE = 4
const ACTION_SIZE = 4
const PRESS_FLAG = 0x80
/** 공식 드라이버는 동작 타입 1과 2를 마우스로 다룬다 */
const MOUSE_TYPES: readonly number[] = [1, 2]
const FLAGS = { mouse: { press: 0x90, release: 0x10 }, key: { press: 0xb0, release: 0x30 } } as const

export interface MacroAction {
  kind: 'key' | 'mouse'
  /** 키보드는 HID usage, 마우스는 버튼 비트마스크 */
  code: number
  isPress: boolean
  /** 다음 동작까지 대기 시간(ms) */
  delay: number
}

export interface DeviceMacro {
  macroId: number
  actions: MacroAction[]
}

export interface EncodedMacros {
  /** 주소 0에 쓰는 100 × u32 LE 오프셋 표 (0 = 비어 있음) */
  table: Uint8Array
  /** 주소 400부터 쓰는 매크로 블록들 */
  blobs: Uint8Array
}

export function encodeMacros(macros: readonly DeviceMacro[]): EncodedMacros {
  const table = new Uint8Array(MACRO_TABLE_SIZE)
  const view = new DataView(table.buffer)
  const blocks: Uint8Array[] = []
  let offset = MACRO_TABLE_SIZE

  const seen = new Set<number>()
  for (const { macroId, actions } of macros) {
    if (!Number.isInteger(macroId) || macroId < 0 || macroId >= MACRO_SLOT_COUNT) {
      throw new RangeError(`Macro id must be 0-${MACRO_SLOT_COUNT - 1}, got ${macroId}`)
    }
    if (seen.has(macroId)) throw new RangeError(`Duplicate macro id ${macroId}`)
    seen.add(macroId)
    if (actions.length === 0) continue
    const block = encodeMacroBlock(actions)
    view.setUint32(macroId * 4, offset, true)
    blocks.push(block)
    offset += block.length
  }

  const blobs = new Uint8Array(offset - MACRO_TABLE_SIZE)
  blocks.reduce((position, block) => {
    blobs.set(block, position)
    return position + block.length
  }, 0)
  return { table, blobs }
}

function encodeMacroBlock(actions: readonly MacroAction[]): Uint8Array {
  const block = new Uint8Array(MACRO_BLOCK_HEADER_SIZE + actions.length * ACTION_SIZE)
  const count = actions.length * 2
  if (count > 0xffff) throw new RangeError(`Too many macro actions: ${actions.length}`)
  block.set([count & 0xff, (count >> 8) & 0xff, 0, 0])
  actions.forEach((action, index) => {
    const flags = FLAGS[action.kind]
    assertU16(action.delay)
    block.set(
      byteValues([action.delay & 0xff, (action.delay >> 8) & 0xff, action.code, action.isPress ? flags.press : flags.release]),
      MACRO_BLOCK_HEADER_SIZE + index * ACTION_SIZE,
    )
  })
  return block
}

export function decodeMacroOffsets(table: Uint8Array): { macroId: number; offset: number }[] {
  return Array.from({ length: MACRO_SLOT_COUNT }, (_, macroId) => ({ macroId, offset: u32le(table, macroId * 4) })).filter(
    ({ offset }) => offset !== 0,
  )
}

/** 매크로 블록 헤더(4바이트)에서 동작 개수를 읽는다. 헤더 값은 동작 수 × 2다. */
export function decodeMacroCount(header: Uint8Array): number {
  return Math.floor(u16le(header, 0) / 2)
}

export function decodeMacroActions(bytes: Uint8Array): MacroAction[] {
  const count = Math.floor(bytes.length / ACTION_SIZE)
  return Array.from({ length: count }, (_, index) => {
    const base = index * ACTION_SIZE
    const flags = bytes[base + 3]
    return {
      kind: MOUSE_TYPES.includes((flags >> 4) & 0x7) ? 'mouse' : 'key',
      code: bytes[base + 2],
      isPress: (flags & PRESS_FLAG) !== 0,
      delay: u16le(bytes, base),
    }
  })
}
