import { describe, expect, it } from 'vitest'
import { NUT87_KEYS, NUT87_LAYOUT_SIZE } from '../../../config/nut87.ts'
import { averageColor, sampleKeyColors } from './keySampler.ts'

describe('averageColor', () => {
  it('averages RGBA pixels and ignores alpha', () => {
    expect(averageColor([0, 0, 0, 255, 100, 50, 10, 0])).toEqual({ r: 50, g: 25, b: 5 })
  })
})

describe('sampleKeyColors', () => {
  it('reads each key area from a canvas laid out like the keyboard', () => {
    const width = 730
    const height = 250
    // 왼쪽 절반은 빨강, 오른쪽 절반은 파랑인 캔버스
    const read = (x: number, _y: number, w: number, h: number) =>
      Array.from({ length: w * h }, (_, i) => (x + (i % w) < width / 2 ? [255, 0, 0, 255] : [0, 0, 255, 255])).flat()

    const entries = sampleKeyColors(read, width, height)
    const colorOf = (label: string) => entries.find((e) => e.slot === NUT87_KEYS.find((k) => k.label === label)!.value)!.color

    expect(entries).toHaveLength(NUT87_KEYS.length)
    expect(colorOf('Esc')).toEqual({ r: 255, g: 0, b: 0 })
    expect(colorOf('→')).toEqual({ r: 0, g: 0, b: 255 })
    expect(NUT87_LAYOUT_SIZE.width).toBeGreaterThan(0)
  })
})
