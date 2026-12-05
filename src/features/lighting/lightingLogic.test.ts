import { describe, expect, it } from 'vitest'
import { LIGHTING_EFFECTS } from '../../config/lightingEffects.ts'
import type { LedEffect } from '../../hid/codecs/lighting.ts'
import { applyColor, hexToRgb, nextCycleEffect, rgbToHex, selectEffect } from './lightingLogic.ts'

const base: LedEffect = {
  mode: 7,
  color: { r: 255, g: 96, b: 0 },
  secondaryColor: { r: 0, g: 0, b: 255 },
  colorMode: 1,
  brightness: 5,
  speed: 4,
  direction: 1,
  effectModeType: 0,
}
const def = (value: number) => LIGHTING_EFFECTS.find((e) => e.value === value)!

describe('selectEffect', () => {
  it('sets the mode and the effect default direction, keeping speed and brightness (official)', () => {
    expect(selectEffect(base, def(10))).toEqual({ ...base, mode: 10, direction: 3 })
    expect(selectEffect(base, def(11))).toEqual({ ...base, mode: 11, direction: 0 })
    expect(base.mode).toBe(7)
  })
})

describe('applyColor', () => {
  it('paints only the chosen slots and returns a new list', () => {
    const colors = Array.from({ length: 128 }, () => ({ r: 0, g: 0, b: 0 }))
    const next = applyColor(colors, [3, 5], { r: 1, g: 2, b: 3 })
    expect(next[3]).toEqual({ r: 1, g: 2, b: 3 })
    expect(next[4]).toEqual({ r: 0, g: 0, b: 0 })
    expect(colors[3]).toEqual({ r: 0, g: 0, b: 0 })
  })
})

describe('color conversion', () => {
  it('round-trips hex and rgb', () => {
    expect(rgbToHex({ r: 255, g: 96, b: 0 })).toBe('#ff6000')
    expect(hexToRgb('#FF6000')).toEqual({ r: 255, g: 96, b: 0 })
    expect(hexToRgb('nope')).toBeNull()
  })
})

describe('nextCycleEffect', () => {
  it('moves to the next effect and wraps around', () => {
    const list = [def(1), def(2), def(3)]
    expect(nextCycleEffect(list, 2)?.value).toBe(3)
    expect(nextCycleEffect(list, 3)?.value).toBe(1)
    expect(nextCycleEffect(list, 99)?.value).toBe(1)
  })
})
