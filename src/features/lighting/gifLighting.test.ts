import { describe, expect, it } from 'vitest'
import { BUILT_IN_GIFS, buildGifUpload, gridToKeyColors, parseGifEffect, parseHexColor } from './gifLighting.ts'

const KEY_COUNT = 87
const frames = (count: number, color = '#010203') => Array.from({ length: count * KEY_COUNT }, () => color)

describe('parseHexColor', () => {
  it('reads long and short hex colors', () => {
    expect(parseHexColor('#ff6000')).toEqual({ r: 255, g: 96, b: 0 })
    expect(parseHexColor('#0f8')).toEqual({ r: 0, g: 255, b: 136 })
  })

  it('rejects anything else', () => {
    expect(() => parseHexColor('red')).toThrow()
  })
})

describe('buildGifUpload', () => {
  it('packs frames with delay 106 - speed (official)', () => {
    const { upload, isTruncated } = buildGifUpload({ gifId: 'x', name: 'x', speed: 87, data: frames(2) }, 64)
    expect(upload.frames).toBe(2)
    expect(upload.delay).toBe(19)
    expect(upload.colors).toHaveLength(2 * KEY_COUNT)
    expect(upload.colors[0]).toEqual({ r: 1, g: 2, b: 3 })
    expect(isTruncated).toBe(false)
  })

  it('keeps only the frames the keyboard can hold', () => {
    const { upload, isTruncated } = buildGifUpload({ gifId: 'x', name: 'x', speed: 100, data: frames(5) }, 3)
    expect(upload.frames).toBe(3)
    expect(upload.colors).toHaveLength(3 * KEY_COUNT)
    expect(isTruncated).toBe(true)
  })
})

describe('parseGifEffect', () => {
  it('accepts the official JSON export format', () => {
    const text = JSON.stringify({ name: 'mine', speed: 50, data: frames(1), cols: [16, 17, 17, 13, 13, 11] })
    expect(parseGifEffect(text, 'id-1')).toMatchObject({ gifId: 'id-1', name: 'mine', speed: 50 })
  })

  it('rejects data that is not whole frames of this keyboard', () => {
    const text = JSON.stringify({ name: 'bad', speed: 50, data: ['#000000'] })
    expect(() => parseGifEffect(text, 'id-1')).toThrow()
  })
})

describe('BUILT_IN_GIFS', () => {
  it('bundles the 7 official NUT87 GIF effects as whole frames', () => {
    expect(BUILT_IN_GIFS.map((gif) => gif.gifId)).toEqual([
      'heart_87',
      'glacier_87',
      'spring_87',
      'jade_87',
      'white_87',
      'plum_87',
      'orange_87',
    ])
    BUILT_IN_GIFS.forEach((gif) => expect(gif.data.length % KEY_COUNT).toBe(0))
  })
})

describe('gridToKeyColors', () => {
  it('takes the first N cells of each grid row, like the official GIF import', () => {
    // 3열 x 2행 격자, 행마다 키가 2개와 1개
    const grid = ['#000001', '#000002', '#000003', '#000004', '#000005', '#000006']
    expect(gridToKeyColors(grid, 3, [2, 1])).toEqual(['#000001', '#000002', '#000004'])
  })
})
