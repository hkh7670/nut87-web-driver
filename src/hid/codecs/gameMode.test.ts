import { describe, expect, it } from 'vitest'
import { decodeGameMode, encodeGameMode, REPORT_RATE_CODES } from './gameMode.ts'

const sample = () => {
  const bytes = new Uint8Array(56)
  bytes[1] = 0b101
  bytes[3] = 10
  bytes[4] = 3
  bytes[5] = 6
  bytes[10] = 0x7e // 의미를 모르는 바이트
  bytes.set([0x40, 0x1f], 18)
  return bytes
}

describe('gameMode codec', () => {
  it('decodes known fields', () => {
    expect(decodeGameMode(sample())).toMatchObject({
      isWinKeyLocked: true,
      isAltTabLocked: false,
      isAltF4Locked: true,
      sleepMinutes: 10,
      keyDelay: 3,
      reportRateCode: 6,
      wirelessReportRateHz: 8000,
    })
  })

  it('round-trips without touching bytes it does not understand', () => {
    const bytes = sample()

    expect([...encodeGameMode(decodeGameMode(bytes))]).toEqual([...bytes])
  })

  it('writes only the changed field', () => {
    const changed = encodeGameMode({ ...decodeGameMode(sample()), keyDelay: 5, isWinKeyLocked: false })

    expect(changed[4]).toBe(5)
    expect(changed[1]).toBe(0b100)
    expect(changed[10]).toBe(0x7e)
  })

  it('maps report rate codes to Hz', () => {
    expect(REPORT_RATE_CODES).toEqual({ 1000: 3, 2000: 4, 4000: 5, 8000: 6 })
  })
})

describe('game mode validation', () => {
  it('refuses values that do not fit in their byte', () => {
    const mode = decodeGameMode(new Uint8Array(56))
    expect(() => encodeGameMode({ ...mode, keyDelay: 256 })).toThrow(RangeError)
    expect(() => encodeGameMode({ ...mode, wirelessReportRateHz: 70000 })).toThrow(RangeError)
  })
})
