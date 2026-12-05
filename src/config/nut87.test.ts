import { describe, expect, it } from 'vitest'
import { findModel, NUT87_KEYS } from './nut87.ts'

describe('NUT87 layout', () => {
  it('has 87 keys with unique slot values', () => {
    expect(NUT87_KEYS).toHaveLength(87)
    expect(new Set(NUT87_KEYS.map((k) => k.value)).size).toBe(87)
  })

  it('keeps every slot inside the 128-slot keymap', () => {
    expect(NUT87_KEYS.every((k) => k.value >= 0 && k.value < 128)).toBe(true)
  })

  it('does not overlap keys in the same row', () => {
    const rowYs = [...new Set(NUT87_KEYS.map((k) => k.y))]
    for (const keys of rowYs.map((y) => NUT87_KEYS.filter((k) => k.y === y))) {
      const sorted = [...keys].sort((a, b) => a.x - b.x)
      sorted.slice(1).forEach((key, i) => expect(key.x).toBeGreaterThanOrEqual(sorted[i].x + sorted[i].w))
    }
  })
})

describe('findModel', () => {
  it('matches the wired and 2.4G product names', () => {
    expect(findModel({ vendorId: 0x0c45, productId: 0x880c, productName: 'NUT87' })?.connection).toBe('usb')
    expect(findModel({ vendorId: 0x0c45, productId: 0xfef9, productName: 'NUT87 2.4G' })?.connection).toBe('2.4g')
  })

  it('rejects other WEIKAV boards that share the product id', () => {
    expect(findModel({ vendorId: 0x0c45, productId: 0x880c, productName: 'NUT75' })).toBeUndefined()
  })
})
