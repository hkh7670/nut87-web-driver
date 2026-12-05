import { assertLength, byteValues } from './bytes.ts'
import { KEY_SLOT_COUNT } from './keymap.ts'

export const LED_EFFECT_SIZE = 16
export const CUSTOM_LED_SIZE = KEY_SLOT_COUNT * 4
const DRIVER_SETTING_FLAG = 0xff
const CHECK_CODE = [0xaa, 0x55] as const

export interface Rgb {
  r: number
  g: number
  b: number
}

export interface LedEffect {
  /** 0 = 끔, 128 = 키별 사용자 지정, 255 = GIF */
  mode: number
  color: Rgb
  secondaryColor: Rgb
  /** 0 = 단색, 1 = RGB */
  colorMode: number
  brightness: number
  speed: number
  direction: number
  effectModeType: number
}

export function decodeLedEffect(bytes: Uint8Array): LedEffect {
  return {
    mode: bytes[0],
    color: { r: bytes[1], g: bytes[2], b: bytes[3] },
    secondaryColor: { r: bytes[5], g: bytes[6], b: bytes[7] },
    colorMode: bytes[8],
    brightness: bytes[9],
    speed: bytes[10],
    direction: bytes[11],
    effectModeType: bytes[12],
  }
}

export function encodeLedEffect(effect: LedEffect): Uint8Array {
  const { color, secondaryColor } = effect
  return Uint8Array.from(byteValues([
    effect.mode,
    color.r,
    color.g,
    color.b,
    DRIVER_SETTING_FLAG,
    secondaryColor.r,
    secondaryColor.g,
    secondaryColor.b,
    effect.colorMode,
    effect.brightness,
    effect.speed,
    effect.direction,
    effect.effectModeType,
    0,
    ...CHECK_CODE,
  ]))
}

/** 키 슬롯(=키 value)별 색상 128개 */
export function decodeCustomLed(bytes: Uint8Array): Rgb[] {
  return Array.from({ length: KEY_SLOT_COUNT }, (_, index) => ({
    r: bytes[index * 4 + 1],
    g: bytes[index * 4 + 2],
    b: bytes[index * 4 + 3],
  }))
}

export function encodeCustomLed(colors: readonly Rgb[]): Uint8Array {
  assertLength(colors.length, KEY_SLOT_COUNT, 'Custom LED colors')
  const bytes = new Uint8Array(CUSTOM_LED_SIZE)
  colors.forEach((color, index) => {
    bytes.set(byteValues([index, color.r, color.g, color.b]), index * 4)
  })
  return bytes
}

/** 2.4G 실시간 색상/음악 데이터에 쓰이는 big-endian RGB565 */
export function rgb565ToRgb(high: number, low: number): Rgb {
  const value = (high << 8) | low
  return { r: ((value >> 11) & 0x1f) << 3, g: ((value >> 5) & 0x3f) << 2, b: (value & 0x1f) << 3 }
}

export function rgbToRgb565(color: Rgb): [number, number] {
  byteValues([color.r, color.g, color.b])
  const value = ((color.r >> 3) << 11) | ((color.g >> 2) << 5) | (color.b >> 3)
  return [(value >> 8) & 0xff, value & 0xff]
}
