import { describe, expect, it } from 'vitest'
import { NUT87_KEYS } from '../../../config/nut87.ts'
import { GRID_COLS, GRID_ROWS, KEY_GRID_POSITIONS, emptyGrid, gridToEntries, hsvToRgb } from './musicGrid.ts'

const position = (label: string) => KEY_GRID_POSITIONS.find((p) => p.key.label === label)!

describe('music grid', () => {
  it('is 6 rows by 17 columns (+1 spare) for the NUT87', () => {
    expect(GRID_ROWS).toBe(6)
    expect(GRID_COLS).toBe(17)
    expect(emptyGrid()[0]).toHaveLength(18)
  })

  it('shifts keys after the official key offsets', () => {
    expect(position('Esc')).toMatchObject({ row: 0, col: 0 })
    expect(position('F1')).toMatchObject({ row: 0, col: 2 })
    expect(position('↑')).toMatchObject({ row: 4, col: 15 })
    expect(position('Space')).toMatchObject({ row: 5, col: 6 })
    expect(position('→')).toMatchObject({ row: 5, col: 16 })
  })

  it('reads one color per key in key order', () => {
    const grid = emptyGrid().map((row, r) => row.map((_, c) => (r === 0 && c === 2 ? { r: 9, g: 9, b: 9 } : _)))
    const entries = gridToEntries(grid)
    expect(entries).toHaveLength(NUT87_KEYS.length)
    expect(entries.find((e) => e.slot === position('F1').key.value)?.color).toEqual({ r: 9, g: 9, b: 9 })
  })

  it('converts hsv like the official helper', () => {
    expect(hsvToRgb(0, 1, 1)).toEqual({ r: 255, g: 0, b: 0 })
    expect(hsvToRgb(120, 1, 1)).toEqual({ r: 0, g: 255, b: 0 })
    expect(hsvToRgb(240, 1, 0.5)).toEqual({ r: 0, g: 0, b: 128 })
  })
})
