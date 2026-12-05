import { describe, expect, it } from 'vitest'
import { MUSIC_BACKGROUNDS } from './musicBackgrounds.ts'
import { MUSIC_MODES, MusicVisualizer, type MusicSettings } from './musicVisualizer.ts'

const settings = (patch: Partial<MusicSettings> = {}): MusicSettings => ({
  mode: 13,
  amplitude: 50,
  background: 0,
  backgroundBrightness: 100,
  ...patch,
})
const litCells = (grid: { r: number; g: number; b: number }[][]) =>
  grid.flat().filter((c) => c.r || c.g || c.b).length
const isByte = (v: number) => Number.isInteger(v) && v >= 0 && v <= 255

/** 같은 소리를 여러 프레임 주고 마지막 프레임을 그린다 */
function renderLoud(mode: MusicSettings['mode'], frames = 30) {
  const visualizer = new MusicVisualizer(() => 0.5)
  let grid = visualizer.render(settings({ mode }))
  for (let i = 0; i < frames; i++) {
    visualizer.updateLevel(800)
    grid = visualizer.render(settings({ mode, amplitude: 100 }))
  }
  return grid
}

describe('MusicVisualizer', () => {
  it('stays dark while there is no sound and no background', () => {
    const visualizer = new MusicVisualizer()
    visualizer.updateLevel(0)
    expect(litCells(visualizer.render(settings()))).toBe(0)
  })

  it.each(MUSIC_MODES)('mode %i lights keys with valid byte colors when music plays', (mode) => {
    const grid = renderLoud(mode)
    expect(litCells(grid)).toBeGreaterThan(0)
    grid.flat().forEach((c) => [c.r, c.g, c.b].forEach((v) => expect(isByte(v)).toBe(true)))
  })

  it.each(MUSIC_BACKGROUNDS.filter((b) => b !== 0))('background %i paints the board even in silence', (background) => {
    const visualizer = new MusicVisualizer()
    expect(litCells(visualizer.render(settings({ background })))).toBeGreaterThan(0)
  })

  it('scales solid backgrounds by the background brightness (official formula)', () => {
    const grid = new MusicVisualizer().render(settings({ background: 7, backgroundBrightness: 50 }))
    // 50 * (255 / 100)는 부동소수점으로 127.4999…라 127, round(127 * 255 / 256) = 127 (공식과 같은 계산)
    expect(grid[0][0]).toEqual({ r: 127, g: 0, b: 0 })
  })

  it('drops to dark after 5 silent frames', () => {
    const visualizer = new MusicVisualizer()
    visualizer.updateLevel(900)
    for (let i = 0; i < 5; i++) visualizer.updateLevel(0)
    expect(litCells(visualizer.render(settings({ mode: 21 })))).toBe(0)
  })
})
