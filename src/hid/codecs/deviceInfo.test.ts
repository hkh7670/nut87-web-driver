import { describe, expect, it } from 'vitest'
import { decodeDeviceInfo, formatVersion } from './deviceInfo.ts'

describe('formatVersion', () => {
  it.each([
    [0x0102, '1.02'],
    [0x0015, '0.15'],
    [0x1234, '12.34'],
  ])('formats %s as %s', (raw, expected) => {
    expect(formatVersion(raw)).toBe(expected)
  })
})

describe('decodeDeviceInfo', () => {
  it('decodes the 48-byte device info block', () => {
    const bytes = new Uint8Array(48)
    bytes.set([1, 1, 0x00, 0x04, 0x45, 0x0c, 0x0c, 0x88, 0x05, 0x01], 0)
    bytes[16] = 2
    bytes[17] = 87
    bytes[18] = 1
    bytes[19] = 1
    bytes.set([0x10, 0x00], 24)
    bytes[30] = 1
    bytes[31] = 1
    bytes[32] = 0
    bytes[33] = 1
    bytes.set([0xff, 0xff], 36)

    expect(decodeDeviceInfo(bytes)).toEqual({
      macroSpaceSize: 1024,
      vendorId: 0x0c45,
      productId: 0x880c,
      version: '1.05',
      workMode: 2,
      batteryLevel: 87,
      chargeStatus: 1,
      currentProfile: 1,
      gifMaxFrames: 16,
      frameVersion: 1,
      lightingVersion: 1,
      isFirmwareCorrupted: false,
      maxProfile: 1,
      externalVersion: null,
    })
  })

  it('falls back to a 512-byte macro space when the flag byte is not 1', () => {
    const bytes = new Uint8Array(48)
    bytes.set([0, 0, 0x00, 0x04])

    expect(decodeDeviceInfo(bytes).macroSpaceSize).toBe(512)
  })

  it('flags corrupted firmware', () => {
    const bytes = new Uint8Array(48)
    bytes[32] = 1

    expect(decodeDeviceInfo(bytes).isFirmwareCorrupted).toBe(true)
  })
})
