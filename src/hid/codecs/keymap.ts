import { assertLength, byteValues } from './bytes.ts'

export const KEY_SLOT_COUNT = 128
export const KEYMAP_SIZE = KEY_SLOT_COUNT * 4

const PageType = {
  DEFAULT: 0,
  MOUSE: 1,
  KEYBOARD: 2,
  CONSUMER: 3,
  MACRO: 6,
  CB: 7,
  MT: 9,
  TGL: 10,
  SOCD: 11,
  FUNC: 13,
} as const
const FUNC_V2_FLAG = 0x80

/** 키 슬롯 하나에 지정된 동작. null은 펌웨어 기본 동작(모든 바이트 0)이다. */
export type KeyAction =
  | { page: 'KEYBOARD'; modifier: number; code: number }
  /** kind 1 = 버튼(비트마스크), 3 = 휠(1 위, 255 아래) */
  | { page: 'MOUSE'; kind: number; value: number }
  | { page: 'CONSUMER'; usage: number }
  /** mode 0 = 한 번, 2 = 다시 누르면 종료, 1 = repeat회 반복 */
  | { page: 'MACRO'; macroId: number; mode: number; repeat: number }
  | { page: 'CB'; modifier1: number; modifier2: number; code: number }
  /** timeTens = 길게 누름 판정 시간 / 10ms */
  | { page: 'MT'; holdCode: number; tapCode: number; timeTens: number }
  | { page: 'TGL'; code: number }
  | { page: 'SOCD'; mode: number; codeA: number; codeB: number }
  | { page: 'FUNC'; id: number }
  | { page: 'FUNC_V2'; first: number; second: number }
  /** 이 앱이 해석하지 않는 페이지. 다시 쓸 때 그대로 보존한다. */
  | { page: 'RAW'; bytes: number[] }

export type KeySlot = KeyAction | null
type Bytes4 = [number, number, number, number]

export function encodeKeyAction(action: KeySlot): Bytes4 {
  return byteValues(encodeUnchecked(action)) as Bytes4
}

function encodeUnchecked(action: KeySlot): Bytes4 {
  if (!action) return [0, 0, 0, 0]
  switch (action.page) {
    case 'KEYBOARD':
      return [PageType.KEYBOARD, action.modifier, action.code, 0]
    case 'MOUSE':
      return [PageType.MOUSE, action.kind, action.value, 0]
    case 'CONSUMER':
      return [PageType.CONSUMER, action.usage & 0xff, (action.usage >> 8) & 0xff, 0]
    case 'MACRO':
      return [PageType.MACRO, action.macroId, action.mode, action.repeat]
    case 'CB':
      return [PageType.CB, action.modifier1, action.modifier2, action.code]
    case 'MT':
      return [PageType.MT, action.holdCode, action.tapCode, action.timeTens]
    case 'TGL':
      return [PageType.TGL, action.code, 0, 0]
    case 'SOCD':
      return [PageType.SOCD, action.mode, action.codeA, action.codeB]
    case 'FUNC':
      return [PageType.FUNC, (action.id >> 16) & 0xff, (action.id >> 8) & 0xff, action.id & 0xff]
    case 'FUNC_V2':
      return [
        FUNC_V2_FLAG | ((action.first >> 8) & 0x7f),
        action.first & 0xff,
        (action.second >> 8) & 0xff,
        action.second & 0xff,
      ]
    case 'RAW':
      return [action.bytes[0], action.bytes[1], action.bytes[2], action.bytes[3]]
  }
}

/**
 * 4바이트를 해석한다. 해석한 값을 다시 인코딩해 원래 바이트가 나오지 않으면
 * (예: 쓰지 않는 바이트에 값이 있음) 그대로 다시 쓸 수 있도록 RAW로 보존한다.
 */
export function decodeKeyAction(bytes: ArrayLike<number>): KeySlot {
  const original: Bytes4 = [bytes[0], bytes[1], bytes[2], bytes[3]]
  const decoded = decodeTyped(original)
  const reencoded = encodeUnchecked(decoded)
  return reencoded.every((value, index) => value === original[index]) ? decoded : { page: 'RAW', bytes: original }
}

function decodeTyped([page, p1, p2, p3]: Bytes4): KeySlot {
  if (page >= FUNC_V2_FLAG) {
    return { page: 'FUNC_V2', first: ((page & 0x7f) << 8) | p1, second: (p2 << 8) | p3 }
  }
  switch (page) {
    case PageType.DEFAULT:
      return null
    case PageType.KEYBOARD:
      return { page: 'KEYBOARD', modifier: p1, code: p2 }
    case PageType.MOUSE:
      return { page: 'MOUSE', kind: p1, value: p2 }
    case PageType.CONSUMER:
      return { page: 'CONSUMER', usage: p1 | (p2 << 8) }
    case PageType.MACRO:
      return { page: 'MACRO', macroId: p1, mode: p2, repeat: p3 }
    case PageType.CB:
      return { page: 'CB', modifier1: p1, modifier2: p2, code: p3 }
    case PageType.MT:
      return { page: 'MT', holdCode: p1, tapCode: p2, timeTens: p3 }
    case PageType.TGL:
      return { page: 'TGL', code: p1 }
    case PageType.SOCD:
      return { page: 'SOCD', mode: p1, codeA: p2, codeB: p3 }
    case PageType.FUNC:
      return { page: 'FUNC', id: (p1 << 16) | (p2 << 8) | p3 }
    default:
      return { page: 'RAW', bytes: [page, p1, p2, p3] }
  }
}

export function decodeKeymap(bytes: Uint8Array): KeySlot[] {
  return Array.from({ length: KEY_SLOT_COUNT }, (_, index) =>
    decodeKeyAction(bytes.subarray(index * 4, index * 4 + 4)),
  )
}

export function encodeKeymap(slots: readonly KeySlot[]): Uint8Array {
  assertLength(slots.length, KEY_SLOT_COUNT, 'Keymap')
  const bytes = new Uint8Array(KEYMAP_SIZE)
  slots.forEach((slot, index) => bytes.set(encodeKeyAction(slot), index * 4))
  return bytes
}

/**
 * 기본 Fn 매트릭스에 들어 있는 기능 ID들. 기능 탭에 보여 줄 항목을 거르는 데 쓴다.
 * 공식과 같이 FUNC_V2 ID는 frameVersion이 0보다 클 때만 모은다.
 */
export function collectFunctionIds(slots: readonly KeySlot[], frameVersion: number): number[] {
  return slots.flatMap((slot) => {
    if (slot?.page === 'FUNC') return slot.id > 0 ? [slot.id] : []
    if (slot?.page === 'FUNC_V2' && frameVersion > 0) return [slot.first, slot.second].filter((id) => id > 0)
    return []
  })
}
