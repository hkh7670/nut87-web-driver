import { describe, expect, it } from 'vitest'
import {
  decodeCustomLed,
  decodeLedEffect,
  encodeCustomLed,
  encodeLedEffect,
  rgb565ToRgb,
  type LedEffect,
} from './lighting.ts'

const effect: LedEffect = {
  mode: 7,
  color: { r: 255, g: 96, b: 0 },
  secondaryColor: { r: 0, g: 0, b: 255 },
  colorMode: 0,
  brightness: 5,
  speed: 3,
  direction: 1,
  effectModeType: 2,
}

describe('LED effect codec', () => {
  it('encodes with the driver flag and check code', () => {
    expect([...encodeLedEffect(effect)]).toEqual([7, 255, 96, 0, 0xff, 0, 0, 255, 0, 5, 3, 1, 2, 0, 0xaa, 0x55])
  })

  it('decodes what it encodes', () => {
    expect(decodeLedEffect(encodeLedEffect(effect))).toEqual(effect)
  })
})

describe('custom LED codec', () => {
  it('writes the slot index as the LED id', () => {
    const colors = Array.from({ length: 128 }, () => ({ r: 0, g: 0, b: 0 }))
    colors[5] = { r: 1, g: 2, b: 3 }

    const bytes = encodeCustomLed(colors)

    expect([...bytes.slice(20, 24)]).toEqual([5, 1, 2, 3])
    expect([...bytes.slice(4, 8)]).toEqual([1, 0, 0, 0])
  })

  it('decodes 128 colors by slot', () => {
    const bytes = new Uint8Array(512)
    bytes.set([5, 9, 8, 7], 20)

    expect(decodeCustomLed(bytes)[5]).toEqual({ r: 9, g: 8, b: 7 })
  })
})

describe('rgb565ToRgb', () => {
  it('expands big-endian RGB565', () => {
    expect(rgb565ToRgb(0xf8, 0x00)).toEqual({ r: 248, g: 0, b: 0 })
    expect(rgb565ToRgb(0x07, 0xe0)).toEqual({ r: 0, g: 252, b: 0 })
    expect(rgb565ToRgb(0x00, 0x1f)).toEqual({ r: 0, g: 0, b: 248 })
  })
})

describe('lighting validation', () => {
  it('refuses a custom color list that does not cover all 128 slots', () => {
    expect(() => encodeCustomLed([{ r: 1, g: 2, b: 3 }])).toThrow(RangeError)
  })

  it('refuses channel values outside 0-255', () => {
    expect(() => encodeLedEffect({ ...effect, brightness: 256 })).toThrow(RangeError)
  })
})
