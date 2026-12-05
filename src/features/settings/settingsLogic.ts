import type { ConnectionType } from '../../config/nut87.ts'
import { REPORT_RATE_CODES, type GameMode } from '../../hid/codecs/gameMode.ts'

/** 공식 NUT87 설정: 보고율 1000/4000/8000Hz, 키 응답 시간 1–5, 2.4G 슬립 1–30분 */
export const REPORT_RATES = [1000, 4000, 8000] as const
export const KEY_DELAY = { min: 1, max: 5 } as const
export const SLEEP_MINUTES = { min: 1, max: 30 } as const
export const SLEEP_MARKS = [1, 10, 20, 30] as const

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(Math.round(value), min), max)

/** 공식: 2.4G에서 wirelessReportRate가 0이 아니면 그 필드(Hz)가 실제 보고율이다 */
function usesWirelessHz(mode: GameMode, connection: ConnectionType): boolean {
  return connection === '2.4g' && mode.wirelessReportRateHz !== 0
}

export function currentReportRate(mode: GameMode, connection: ConnectionType): number | null {
  if (usesWirelessHz(mode, connection)) return mode.wirelessReportRateHz
  const entry = Object.entries(REPORT_RATE_CODES).find(([, code]) => code === mode.reportRateCode)
  return entry ? Number(entry[0]) : null
}

export function withReportRate(mode: GameMode, connection: ConnectionType, hz: number): GameMode {
  if (usesWirelessHz(mode, connection)) return { ...mode, wirelessReportRateHz: hz }
  const code = REPORT_RATE_CODES[hz]
  if (code === undefined) throw new Error(`Unsupported report rate: ${hz}`)
  return { ...mode, reportRateCode: code }
}

/** 0 = 슬립 끔 */
export function withSleepMinutes(mode: GameMode, minutes: number): GameMode {
  return {
    ...mode,
    sleepMinutes: minutes <= 0 ? 0 : clamp(minutes, SLEEP_MINUTES.min, SLEEP_MINUTES.max),
  }
}

export function withKeyDelay(mode: GameMode, delay: number): GameMode {
  return { ...mode, keyDelay: clamp(delay, KEY_DELAY.min, KEY_DELAY.max) }
}
