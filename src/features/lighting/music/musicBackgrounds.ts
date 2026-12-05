import type { Rgb } from '../../../hid/codecs/lighting.ts'
import { GRID_COLS, GRID_ROWS, hsvToRgb, type MusicGrid } from './musicGrid.ts'

/** 공식 배경 모드 값 (music_bg_text 순서) */
export const MUSIC_BACKGROUNDS = [0, 6, 7, 8, 9, 10, 11, 1, 2, 4, 5] as const
export type MusicBackground = (typeof MUSIC_BACKGROUNDS)[number]

const SOLID: Partial<Record<number, Rgb>> = {
  6: { r: 255, g: 255, b: 255 },
  7: { r: 255, g: 0, b: 0 },
  8: { r: 255, g: 64, b: 0 },
  9: { r: 255, g: 255, b: 0 },
  10: { r: 0, g: 0, b: 255 },
  11: { r: 0, g: 255, b: 0 },
}
const GRADIENTS: Partial<Record<number, readonly Rgb[]>> = {
  1: [
    { r: 0, g: 255, b: 0 },
    { r: 255, g: 255, b: 0 },
    { r: 255, g: 0, b: 0 },
  ],
  2: [
    { r: 255, g: 0, b: 255 },
    { r: 0, g: 0, b: 255 },
    { r: 0, g: 255, b: 255 },
    { r: 0, g: 255, b: 0 },
    { r: 255, g: 255, b: 0 },
    { r: 255, g: 0, b: 0 },
  ],
}

export interface BackgroundContext {
  /** 배경 밝기 10~100 */
  brightness: number
  /** 배경 색상이 돌아가는 각도 (공식 ae) */
  hue: number
  centerRow: number
  centerCol: number
}

const scale = (level: number, color: Rgb): Rgb => ({
  r: Math.round((level * color.r) / 256),
  g: Math.round((level * color.g) / 256),
  b: Math.round((level * color.b) / 256),
})

const level255 = (brightness: number) => Math.round(brightness * (255 / 100))

/** 배경을 칠한다 (공식 ye). value를 주면 무지개 배경의 밝기를 그 값으로 쓴다. */
export function paintBackground(grid: MusicGrid, mode: number, context: BackgroundContext, value?: number): void {
  const solid = SOLID[mode]
  if (solid) {
    const color = scale(level255(context.brightness), solid)
    grid.forEach((row) => row.fill(color))
    return
  }
  const gradient = GRADIENTS[mode]
  if (gradient) {
    paintRowGradient(grid, gradient, level255(context.brightness))
    return
  }
  if (mode === 4) paintRadialRainbow(grid, context, value)
  if (mode === 5) {
    const color = hsvToRgb(Math.round(context.hue) % 360, 1, level255(context.brightness) / 255)
    forEachCell((row, col) => (grid[row][col] = color))
  }
}

function forEachCell(paint: (row: number, col: number) => void) {
  for (let row = 0; row < GRID_ROWS; row++) for (let col = 0; col < GRID_COLS; col++) paint(row, col)
}

function paintRowGradient(grid: MusicGrid, colors: readonly Rgb[], level: number) {
  const perColor = Math.floor(GRID_ROWS / colors.length)
  const extra = GRID_ROWS % colors.length
  let row = 0
  colors.forEach((base, index) => {
    const color = scale(level, base)
    const count = perColor + (index < extra ? 1 : 0)
    for (let i = 0; i < count && row < GRID_ROWS; i++, row++) {
      for (let col = 0; col < GRID_COLS; col++) grid[row][col] = color
    }
  })
}

function paintRadialRainbow(grid: MusicGrid, context: BackgroundContext, value?: number) {
  const level = level255(context.brightness)
  forEachCell((row, col) => {
    const angle = Math.atan2(row - context.centerRow, col - context.centerCol)
    let hue = context.hue + ((180 + (180 / Math.PI) * angle) % 360)
    if (hue < 0) hue += 360
    if (hue >= 360) hue -= 360
    grid[row][col] = hsvToRgb(hue, 1, value || level / 255)
  })
}
