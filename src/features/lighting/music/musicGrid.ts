import { NUT87_FEATURES, NUT87_KEYS, type KeyDef } from '../../../config/nut87.ts'
import type { Rgb } from '../../../hid/codecs/lighting.ts'
import type { MusicFrameEntry } from '../../../hid/nut87Client.ts'

/** 음악 시각화 격자. grid[row][col] */
export type MusicGrid = Rgb[][]

const BLACK: Rgb = { r: 0, g: 0, b: 0 }

const rowsOfKeys: readonly (readonly KeyDef[])[] = [...new Set(NUT87_KEYS.map((key) => key.y))].map((y) =>
  NUT87_KEYS.filter((key) => key.y === y),
)

/** 격자 행 수 (공식 ie) */
export const GRID_ROWS = rowsOfKeys.length
/** 패턴이 쓰는 열 수 (공식 N = 가장 긴 행 + maxColOffset 0) */
export const GRID_COLS = Math.max(...rowsOfKeys.map((row) => row.length))

/**
 * 키마다 격자 위치. 공식처럼 행 안의 순서에 keyOffset을 누적해 더한다
 * (F1, Z, ↑, Space, R-Alt 뒤로 빈 칸이 생겨 실제 배열과 비슷해진다).
 */
export const KEY_GRID_POSITIONS: readonly { key: KeyDef; row: number; col: number }[] = rowsOfKeys.flatMap(
  (keys, row) => {
    let shift = 0
    return keys.map((key, index) => {
      shift += NUT87_FEATURES.musicKeyOffsets[key.value] ?? 0
      return { key, row, col: index + shift }
    })
  },
)

/** 빈 격자. 공식처럼 한 열 더 크게 만든다. */
export function emptyGrid(): MusicGrid {
  return Array.from({ length: GRID_ROWS }, () => Array.from({ length: GRID_COLS + 1 }, () => BLACK))
}

/** 격자를 키보드로 보낼 키별 색으로 바꾼다 (키 순서 = NUT87_KEYS) */
export function gridToEntries(grid: MusicGrid): MusicFrameEntry[] {
  return KEY_GRID_POSITIONS.map(({ key, row, col }) => ({ slot: key.value, color: grid[row]?.[col] ?? BLACK }))
}

/** 공식 HSV→RGB (hue 0~360, s/v 0~1) */
export function hsvToRgb(hue: number, saturation: number, value: number): Rgb {
  const chroma = value * saturation
  const x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1))
  const m = value - chroma
  const [r, g, b] =
    hue >= 0 && hue < 60
      ? [chroma, x, 0]
      : hue >= 60 && hue < 120
        ? [x, chroma, 0]
        : hue >= 120 && hue < 180
          ? [0, chroma, x]
          : hue >= 180 && hue < 240
            ? [0, x, chroma]
            : hue >= 240 && hue < 300
              ? [x, 0, chroma]
              : [chroma, 0, x]
  return { r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255) }
}
