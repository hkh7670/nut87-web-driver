import { assertU16, byteValues, u16le } from './bytes.ts'

export const GAME_MODE_SIZE = 56

/** 보고율(Hz) → 펌웨어 코드 */
export const REPORT_RATE_CODES: Readonly<Record<number, number>> = {
  1000: 3,
  2000: 4,
  4000: 5,
  8000: 6,
}

export interface GameMode {
  isWinKeyLocked: boolean
  isAltTabLocked: boolean
  isAltF4Locked: boolean
  /** 0 = 끔 */
  sleepMinutes: number
  keyDelay: number
  reportRateCode: number
  /** 0이 아니면 2.4G에서 이 값이 실제 보고율(Hz)이다 */
  wirelessReportRateHz: number
  /** 해석하지 않는 바이트까지 보존해 다시 쓰기 위한 원본 */
  raw: Uint8Array
}

export function decodeGameMode(bytes: Uint8Array): GameMode {
  return {
    isWinKeyLocked: (bytes[1] & 0b001) !== 0,
    isAltTabLocked: (bytes[1] & 0b010) !== 0,
    isAltF4Locked: (bytes[1] & 0b100) !== 0,
    sleepMinutes: bytes[3],
    keyDelay: bytes[4],
    reportRateCode: bytes[5],
    wirelessReportRateHz: u16le(bytes, 18),
    raw: bytes.slice(0, GAME_MODE_SIZE),
  }
}

export function encodeGameMode(mode: GameMode): Uint8Array {
  const bytes = new Uint8Array(GAME_MODE_SIZE)
  bytes.set(mode.raw.subarray(0, GAME_MODE_SIZE))
  bytes[1] =
    (bytes[1] & ~0b111) |
    (mode.isWinKeyLocked ? 0b001 : 0) |
    (mode.isAltTabLocked ? 0b010 : 0) |
    (mode.isAltF4Locked ? 0b100 : 0)
  bytes.set(byteValues([mode.sleepMinutes, mode.keyDelay, mode.reportRateCode]), 3)
  const wirelessHz = assertU16(mode.wirelessReportRateHz)
  bytes[18] = wirelessHz & 0xff
  bytes[19] = (wirelessHz >> 8) & 0xff
  return bytes
}
