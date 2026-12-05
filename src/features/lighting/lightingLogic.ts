import type { LightingEffectDef } from '../../config/lightingEffects.ts'
import type { LedEffect, Rgb } from '../../hid/codecs/lighting.ts'

/** 효과를 고른다: 모드와 그 효과의 기본 방향만 바꾸고 나머지는 유지한다 (공식과 같다) */
export function selectEffect(current: LedEffect, effect: LightingEffectDef): LedEffect {
  return { ...current, mode: effect.value, direction: effect.defaultDirection }
}

export function applyColor(colors: readonly Rgb[], slots: readonly number[], color: Rgb): Rgb[] {
  const targets = new Set(slots)
  return colors.map((current, slot) => (targets.has(slot) ? color : current))
}

const toHexByte = (value: number) => value.toString(16).padStart(2, '0')

export function rgbToHex({ r, g, b }: Rgb): string {
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`
}

export function hexToRgb(hex: string): Rgb | null {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  if (!match) return null
  return { r: parseInt(match[1], 16), g: parseInt(match[2], 16), b: parseInt(match[3], 16) }
}

/** 효과 자동 순환에서 다음 효과. 지금 효과가 목록에 없으면 처음으로 간다. */
export function nextCycleEffect(effects: readonly LightingEffectDef[], currentMode: number): LightingEffectDef | undefined {
  const index = effects.findIndex((effect) => effect.value === currentMode)
  return effects[(index + 1) % effects.length]
}
