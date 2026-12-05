import { describe, expect, it } from 'vitest'
import { decodeGameMode, type GameMode } from '../../hid/codecs/gameMode.ts'
import {
  currentReportRate,
  withKeyDelay,
  withReportRate,
  withSleepMinutes,
} from './settingsLogic.ts'

function mode(patch: Partial<GameMode> = {}): GameMode {
  const bytes = new Uint8Array(56)
  bytes[3] = 10
  bytes[4] = 3
  bytes[5] = 6
  return { ...decodeGameMode(bytes), ...patch }
}

describe('report rate', () => {
  it('maps the firmware code to Hz', () => {
    expect(currentReportRate(mode({ reportRateCode: 3 }), 'usb')).toBe(1000)
    expect(currentReportRate(mode({ reportRateCode: 5 }), '2.4g')).toBe(4000)
  })

  it('writes the firmware code when the dongle has no wireless Hz field', () => {
    const next = withReportRate(mode(), '2.4g', 1000)
    expect(next.reportRateCode).toBe(3)
    expect(next.wirelessReportRateHz).toBe(0)
  })

  it('writes Hz into the wireless field on 2.4G when the keyboard uses it', () => {
    const current = mode({ wirelessReportRateHz: 8000 })
    expect(currentReportRate(current, '2.4g')).toBe(8000)
    const next = withReportRate(current, '2.4g', 4000)
    expect(next.wirelessReportRateHz).toBe(4000)
    expect(next.reportRateCode).toBe(6)
  })

  it('ignores the wireless field on USB', () => {
    const next = withReportRate(mode({ wirelessReportRateHz: 8000 }), 'usb', 1000)
    expect(next.reportRateCode).toBe(3)
    expect(next.wirelessReportRateHz).toBe(8000)
  })
})

describe('sleep and key delay', () => {
  it('clamps sleep to 1–30 minutes and 0 turns it off', () => {
    expect(withSleepMinutes(mode(), 0).sleepMinutes).toBe(0)
    expect(withSleepMinutes(mode(), 45).sleepMinutes).toBe(30)
    expect(withSleepMinutes(mode(), -1).sleepMinutes).toBe(0)
  })

  it('clamps key delay to 1–5 without touching the original', () => {
    const original = mode()
    expect(withKeyDelay(original, 9).keyDelay).toBe(5)
    expect(withKeyDelay(original, 0).keyDelay).toBe(1)
    expect(original.keyDelay).toBe(3)
  })
})
