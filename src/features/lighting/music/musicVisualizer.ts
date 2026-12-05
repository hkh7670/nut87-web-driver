import type { Rgb } from '../../../hid/codecs/lighting.ts'
import { paintBackground, type BackgroundContext } from './musicBackgrounds.ts'
import { LEFT_HEART_LAYERS, RIGHT_HEART_LAYERS } from './dualHeartLayers.ts'
import { GRID_COLS as COLS, GRID_ROWS as ROWS, emptyGrid, hsvToRgb, type MusicGrid } from './musicGrid.ts'

/** 공식 표시 모드 값 (music_mode_text 순서, 화면 연동 100은 제외) */
export const MUSIC_MODES = [13, 22, 14, 15, 16, 18, 19, 17, 20, 21, 4] as const
export type MusicMode = (typeof MUSIC_MODES)[number]

export interface MusicSettings {
  mode: MusicMode
  /** 진폭(민감도) 1~100 */
  amplitude: number
  background: number
  /** 배경 밝기 10~100 */
  backgroundBrightness: number
}

/** 공식 center: 짝수면 가운데 두 개 중 앞쪽 */
const centerIndex = (length: number) => (length % 2 === 0 ? length / 2 - 1 : Math.floor(length / 2))
const CENTER_ROW = centerIndex(ROWS)
const CENTER_COL = centerIndex(COLS)
/** 가운데 행(또는 두 행) */
const MIDDLE_ROWS = ROWS % 2 === 0 ? [Math.floor(ROWS / 2) - 1, Math.floor(ROWS / 2)] : [Math.floor(ROWS / 2)]
const RING_STEP = 0.005

const inGrid = (row: number, col: number) => col >= 0 && col < COLS && row >= 0 && row < ROWS
const dim = (color: Rgb, factor: number): Rgb => ({
  r: Math.round(color.r * factor),
  g: Math.round(color.g * factor),
  b: Math.round(color.b * factor),
})
const maxDistanceFromCenter = () => {
  let max = 0
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) max = Math.max(max, Math.hypot(col - CENTER_COL, row - CENTER_ROW))
  }
  return max
}

/**
 * 공식 음악 시각화(키보드 조명)를 옮긴 것. 프레임마다 render를 부르면 애니메이션 상태가 이어진다.
 * 상태 변수 이름 옆의 기호는 공식 코드의 변수다.
 */
export class MusicVisualizer {
  private backgroundHue = 0 // ae
  private phase = 0 // oe
  private hueShift = 0 // ce
  private smoothedSteps = 0 // le
  private smoothed = 0 // w
  private rotation = 0 // T
  private volcanoHeight = 0 // Ee
  private volcanoPending = 0 // De
  private forkPhase = 0 // je
  private silentFrames = 0 // S
  private level = 0 // x

  private readonly random: () => number

  constructor(random: () => number = Math.random) {
    this.random = random
  }

  /**
   * 음량을 반영한다 (공식 ge). loudness는 0~1000이며, 5프레임 연속 무음이면 레벨을 0으로 내린다.
   */
  updateLevel(loudness: number): void {
    if (loudness > 0) {
      this.silentFrames = 0
      this.level = Math.min(1, loudness / 1000)
    } else if (++this.silentFrames >= SILENCE_FRAMES) {
      this.level = 0
    }
    if (this.backgroundHue >= 360) this.backgroundHue = 0
    this.backgroundHue += 10
  }

  /** 한 프레임을 그린다 (공식 _e) */
  render(settings: MusicSettings): MusicGrid {
    const grid = emptyGrid()
    if (settings.background) paintBackground(grid, settings.background, this.backgroundContext(settings))
    if (this.level <= 0) return grid
    const sensitivity = settings.amplitude / 100
    switch (settings.mode) {
      case 4:
        this.curvatureSteps(grid, settings)
        break
      case 13:
        this.danceRings(grid, sensitivity)
        break
      case 14:
        this.dustSpiral(grid, sensitivity)
        break
      case 15:
        this.volcano(grid, sensitivity)
        break
      case 16:
        this.lightArrow(grid, sensitivity)
        break
      case 17:
        this.firefly(grid, sensitivity)
        break
      case 18:
        this.cocoon(grid, sensitivity)
        break
      case 19:
        this.tuningFork(grid, sensitivity)
        break
      case 20:
        this.curvatureTrack(grid, sensitivity)
        break
      case 21:
        this.rowWave(grid, sensitivity)
        break
      case 22:
        this.dualHeart(grid, sensitivity)
        break
    }
    return grid
  }

  private backgroundContext(settings: MusicSettings): BackgroundContext {
    return {
      brightness: settings.backgroundBrightness,
      hue: this.backgroundHue,
      centerRow: CENTER_ROW,
      centerCol: CENTER_COL,
    }
  }

  private advanceRing() {
    this.phase += RING_STEP
    if (this.phase >= 1) this.phase = 0
    this.hueShift += 0.005
    if (this.hueShift >= 1) this.hueShift = 0
  }

  /** 단계 수만큼 켤지 (공식: 아주 작은 소리는 0단계) */
  private smoothSteps(count: number, sensitivity: number): number {
    const level = Math.min(this.level, 1)
    const threshold = Math.max(0.01, 0.06 - level * 0.05)
    const target = level < threshold ? 0 : Math.max(1, Math.min(count, Math.round(this.level * count)))
    this.smoothedSteps += (target - this.smoothedSteps) * sensitivity
    return this.smoothedSteps
  }

  private ringHues(count: number): number[] {
    return Array.from({ length: count }, (_, index) => (this.phase - index / count + 1) % 1)
  }

  /** 13 비트에 맞춰 춤추기: 가운데에서 퍼지는 고리 (공식 we, 기본 고리 계산 경로) */
  private danceRings(grid: MusicGrid, sensitivity: number) {
    const maxDistance = maxDistanceFromCenter()
    const ringCount = Math.max(4, Math.ceil(maxDistance))
    const rings: { row: number; col: number }[][] = Array.from({ length: ringCount }, () => [])
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const dx = col - CENTER_COL
        const dy = row - CENTER_ROW
        const ring = Math.floor((Math.hypot(dx, dy) / maxDistance) * (ringCount - 0.01))
        const isCenter = ring === 0 && Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5
        if (!isCenter && ring >= 0 && ring < ringCount) rings[ring].push({ row, col })
      }
    }
    if (rings[1] && rings[1].length > 2 && rings[2]) {
      const first = rings[1].shift()
      const moved = ROWS < 6 ? rings[1].splice(4, 1)[0] : rings[1].pop()
      if (first) rings[2].push(first)
      if (moved) rings[2].push(moved)
    }
    this.advanceRing()
    const hues = this.ringHues(ringCount)
    const lit = Math.round(this.smoothSteps(ringCount, sensitivity))
    grid[CENTER_ROW][CENTER_COL] = hsvToRgb((this.hueShift * 360) % 360, 1, 1)
    for (let ring = 0; ring < lit; ring++) {
      if (!rings[ring]?.length) continue
      const color = hsvToRgb(((hues[ring] + this.hueShift) * 360) % 360, 1, 1)
      rings[ring].forEach(({ row, col }) => inGrid(row, col) && (grid[row][col] = color))
    }
  }

  /** 22 듀얼 하트 댄스 (공식 F, 87키 표) */
  private dualHeart(grid: MusicGrid, sensitivity: number) {
    const steps = Math.ceil((LEFT_HEART_LAYERS.length + RIGHT_HEART_LAYERS.length) / 2)
    this.advanceRing()
    const hues = this.ringHues(steps)
    const lit = Math.ceil(this.smoothSteps(steps, sensitivity))
    for (const layers of [LEFT_HEART_LAYERS, RIGHT_HEART_LAYERS]) {
      for (let step = 0; step < lit; step++) {
        if (!LEFT_HEART_LAYERS[step]) continue
        const color = hsvToRgb(((hues[step] + this.hueShift) * 360) % 360, 1, 1)
        layers[step]?.forEach(([col, row]) => inGrid(row, col) && (grid[row][col] = color))
      }
    }
  }

  /** 14 먼지 빛 소용돌이: 가운데에서 도는 네 갈래 선 (공식 Te) */
  private dustSpiral(grid: MusicGrid, sensitivity: number) {
    this.smoothed += (this.level - this.smoothed) * sensitivity
    this.rotation += 4
    if (this.rotation >= 360) this.rotation = 0
    const level = Math.min(this.smoothed, 1)
    const length = Math.max(1, maxDistanceFromCenter() * level)
    const colors: Rgb[] = [
      { r: 0, g: 255, b: 0 },
      { r: 0, g: 0, b: 255 },
      { r: 255, g: 255, b: 0 },
      { r: 255, g: 0, b: 0 },
    ]
    const angles = [0, 45, 90, 135]
    colors.forEach((color, index) => {
      const radians = (((angles[index] + this.rotation) % 360) * Math.PI) / -180
      const dx = Math.cos(radians) * level * 2
      const dy = Math.sin(radians) * level
      for (let t = -length; t <= length; t += 0.5) {
        const col = Math.round(CENTER_COL + dx * t)
        const row = Math.round(CENTER_ROW + dy * t)
        if (inGrid(row, col)) grid[row][col] = color
      }
    })
  }

  /** 15 잠든 화산: 왼쪽·가운데·오른쪽 봉우리 (공식 Oe, 기본 경로) */
  private volcano(grid: MusicGrid, sensitivity: number) {
    this.hueShift = (this.hueShift + 0.01) % 1
    const hue = (this.hueShift * 360) % 360
    const leftWidths = [3, 3, 2, 2, 2, 1]
    // 87키는 75~90 범위라 공식 기본 폭을 쓴다
    const rightWidths = [4, 3, 3, 3, 2, 1]
    const right = COLS - 1
    const target = Math.min(ROWS, Math.floor((this.level + sensitivity * 0.5) * ROWS))
    let height = this.volcanoHeight
    if (this.volcanoPending > 0) {
      this.volcanoPending -= 1
      height = Math.min(ROWS, this.volcanoHeight + 1)
      this.volcanoHeight = height
    } else if (this.volcanoPending < 0) {
      this.volcanoPending += 1
      height = Math.max(0, this.volcanoHeight - 1)
      this.volcanoHeight = height
    } else {
      this.volcanoPending = target - this.volcanoHeight
    }
    const layers = Math.min(height, ROWS)
    if (layers <= 0) return
    const left = hsvToRgb(hue % 360, 1, 1)
    const middle = hsvToRgb((hue + 120) % 360, 1, 1)
    const rightColor = hsvToRgb((hue + 240) % 360, 1, 1)
    for (let layer = 0; layer < layers; layer++) {
      const row = ROWS - 1 - layer
      const leftEnd = Math.min(COLS - 1, (leftWidths[layer] || 1) - 1)
      for (let col = 0; col <= leftEnd; col++) grid[row][col] = left
      const rightStart = Math.max(0, right - (rightWidths[layer] || 1) + 1)
      for (let col = rightStart; col <= right; col++) grid[row][col] = rightColor
    }
    for (let layer = 0; layer < layers; layer++) {
      const row = ROWS - 1 - layer
      const from = (leftWidths[layer] ?? 1) - 1 + 1
      const to = right - (rightWidths[layer] ?? 1) + 1 - 1
      const span = Math.max(0, to - from + 1)
      if (span <= 0) continue
      const center = (from + to) / 2
      const ratio = layers === 1 ? 0 : layer / (layers - 1)
      const half = Math.max(1, Math.floor(span * (1 - ratio))) / 2
      for (let col = Math.max(from, Math.ceil(center - half)); col <= Math.min(to, Math.floor(center + half)); col++) {
        grid[row][col] = middle
      }
    }
  }

  /** 16 뚫어지는 빛의 화살: 오른쪽에서 뻗는 막대와 화살 모양 (공식 ke, 6행 표) */
  private lightArrow(grid: MusicGrid, sensitivity: number) {
    this.smoothed += (this.level - this.smoothed) * sensitivity
    const level = Math.min(this.smoothed, 1)
    const boost = 1 + level * 0.2
    this.hueShift = (this.hueShift + 0.005) % 1
    const hue = (this.hueShift * 360) % 360
    const arrow = hsvToRgb(hue, 1, 1)
    const bar = hsvToRgb((hue + 180) % 360, 1, 1)
    const length = Math.min(1, level + sensitivity * 0.1) * COLS
    MIDDLE_ROWS.forEach((row) => {
      for (let i = 0; i < length; i++) {
        const col = COLS - 1 - i
        if (col >= 0) grid[row][col] = bar
      }
    })
    // 공식은 소수 그대로 보내 장치 쪽에서 잘린다. 같은 결과가 되도록 내림한다.
    const boosted = {
      r: Math.floor(Math.min(255, arrow.r * boost)),
      g: Math.floor(Math.min(255, arrow.g * boost)),
      b: Math.floor(Math.min(255, arrow.b * boost)),
    }
    ARROW_CELLS.forEach(([row, col]) => {
      if (row < ROWS && col < COLS) grid[row][col] = boosted
    })
  }

  /** 17 반딧불이 흔적: 행마다 왼쪽에서 자라는 막대 (공식 Ie) */
  private firefly(grid: MusicGrid, sensitivity: number) {
    this.smoothed += (this.level - this.smoothed) * sensitivity * 0.8
    const level = Math.min(this.smoothed, 1)
    this.phase += 0.02
    if (this.phase >= Math.PI * 2) this.phase = 0
    this.hueShift = (this.hueShift + 0.01) % 1
    for (let row = 0; row < ROWS; row++) {
      const seed = row * 123.456 + this.phase * 10
      const mix =
        (Math.sin(seed) * 0.5 + 0.5) * 0.3 +
        (Math.sin(seed * 1.618) * 0.5 + 0.5) * 0.6 +
        (Math.sin(seed * 2.718) * 0.5 + 0.5) * 0.1
      const length = Math.max(0, Math.floor(level * COLS * 1.2 * mix))
      const color = hsvToRgb((this.hueShift * 360 + (row / ROWS) * 180) % 360, 1, 1)
      for (let col = 0; col < Math.min(length, COLS); col++) grid[row][col] = color
    }
  }

  /** 18 빛 고치 공명: 오른쪽 위에서 왼쪽 아래로 꺾이는 테두리 (공식 Ae) */
  private cocoon(grid: MusicGrid, sensitivity: number) {
    this.smoothed += (this.level - this.smoothed) * sensitivity
    const level = this.smoothed
    const width = Math.ceil(COLS * level)
    this.hueShift = (this.hueShift + 0.005) % 1
    const hue = this.hueShift * 360
    const colorAt = (value: number) => hsvToRgb(Math.round(value), 1, 1)
    if (width <= 0) return
    const start = Math.max(0, COLS - width)
    for (let col = start; col < COLS; col++) grid[0][col] = colorAt((hue + (col / COLS) * 120) % 360)
    const lastCol = COLS - 1
    for (let row = 0; row < Math.ceil(ROWS * level); row++) {
      grid[row][lastCol] = colorAt((hue + 60 + (row / ROWS) * 120) % 360)
    }
    const bottom = ROWS - 1
    const dx = COLS - 1 - start
    const dy = 0 - bottom
    const steps = Math.max(Math.abs(dx), Math.abs(dy))
    if (steps <= 0) return
    for (let step = 0; step <= steps; step++) {
      const col = Math.round(start + (step * dx) / steps)
      const row = Math.round(bottom + (step * dy) / steps)
      const color = colorAt((hue + step * (180 / steps)) % 360)
      for (let t = 0; t < 2; t++) {
        const c = col + t - 1
        if (inGrid(row, c)) grid[row][c] = color
        if (t < 1) {
          const r = row + t - 1
          if (inGrid(r, col) && r !== row) grid[r][col] = color
        }
      }
    }
  }

  /** 19 음차 진동: 가운데에서 양쪽으로 흔들리며 내려가는 두 줄기 (공식 Me) */
  private tuningFork(grid: MusicGrid, sensitivity: number) {
    this.smoothed = Math.max(0, Math.min(this.smoothed + (this.level - this.smoothed) * sensitivity, 1))
    const level = this.smoothed
    this.forkPhase += 0.1
    if (this.forkPhase >= Math.PI * 2) this.forkPhase = 0
    this.hueShift = (this.hueShift + 0.005 + level * 0.01) % 1
    const hue = this.hueShift * 360
    const half = Math.floor(COLS / 2)
    const jitter = (this.random() - 0.5) * level * 0.1
    const length = Math.floor(Math.max(2, half * 0.2 + level * half * 0.6 + jitter * half * 0.15))
    const spread = Math.floor(
      level * COLS * 0.15 + level * COLS * 0.2 + (this.random() - 0.5) * level * COLS * 0.15,
    )
    const branch = (startCol: number, step: number, color: Rgb, length: number, isLeft: boolean) => {
      const thickness = spread > 2 ? 3 : 2
      const trail = Math.min(2, Math.floor(level * 2))
      const wobble = level * 0.8
      const amplitude = (this.random() * 2 - 1) * wobble
      const frequency = 0.2 + level * 0.4 + this.random() * wobble * 0.1
      const offset = this.forkPhase + (this.random() - 0.5) * wobble
      for (let i = 0; i < length; i++) {
        const col = startCol + i * step
        let shift = 0
        if (level > 0.1) {
          shift = Math.floor(amplitude * (Math.sin(i * frequency + offset) + (this.random() - 0.5) * wobble * 0.5))
        }
        const row = i + shift
        if (row >= 0 && row < ROWS) {
          for (let t = 0; t < thickness; t++) {
            const c = isLeft ? col + t : col + t + 1
            if (c >= 0 && c < COLS) grid[row][c] = color
          }
        }
        for (let back = 1; back <= trail; back++) {
          const trailCol = col - step * back
          let trailShift = 0
          if (level > 0.1) {
            trailShift = Math.floor(
              amplitude * (Math.sin((i - back) * frequency + offset) + (this.random() - 0.5) * wobble * 0.3),
            )
          }
          const trailRow = i - back + trailShift
          if (inGrid(trailRow, trailCol) && grid[trailRow][trailCol].r === 0) {
            grid[trailRow][trailCol] = dim(color, 0.5 - back * 0.2)
          }
        }
      }
    }
    const left = hsvToRgb(Math.round((hue + level * 60) % 360), 1, 1)
    const right = hsvToRgb(Math.round((hue + 180 + level * 60) % 360), 1, 1)
    if (length > 0) {
      branch(half - 1 - spread, -1, left, length, true)
      branch(half + 1 + spread, -1, right, length, false)
    }
  }

  /** 20 곡률 유산 트랙: 가운데 행에서 출렁이는 무지개 파도 (공식 Ne) */
  private curvatureTrack(grid: MusicGrid, sensitivity: number) {
    const level = Math.min(this.level, 1)
    this.advanceWave()
    for (let col = 0; col < COLS; col++) {
      const wave = Math.sin(this.phase + (col / COLS) * Math.PI * 2)
      const falloff = 1 - (col / (COLS - 1)) ** 0.8
      const height = (1 + level * 2) * Math.max(0.3, (sensitivity * 100) / 50) * falloff
      this.paintWaveColumn(grid, col, Math.round(wave * height))
    }
  }

  /** 21 행파 리듬: 오른쪽부터 소리 크기만큼 출렁이는 파도 (공식 Fe) */
  private rowWave(grid: MusicGrid, sensitivity: number) {
    this.smoothed += (this.level - this.smoothed) * ROW_WAVE_SMOOTHING
    const level = Math.min(this.smoothed, 1)
    this.advanceWave()
    const baseHeight = Math.max(2, Math.floor(ROWS / 2.5))
    const minWidth = Math.floor(COLS / 4)
    const width = minWidth + Math.floor((COLS - minWidth) * level)
    for (let col = COLS - width; col < COLS; col++) {
      const wave = Math.sin(this.phase + (col / COLS) * Math.PI * 2)
      const falloff = 1 - (col / (COLS - 1)) ** 1.2
      const height = Math.max(2, baseHeight * 0.6) * (1 + level) * Math.max(0.3, (sensitivity * 100) / 50) * falloff
      this.paintWaveColumn(grid, col, Math.round(wave * height))
    }
  }

  private advanceWave() {
    this.phase += 0.5
    if (this.phase >= Math.PI * 2) this.phase = 0
    this.hueShift = (this.hueShift + 0.02) % 1
  }

  private paintWaveColumn(grid: MusicGrid, col: number, offset: number) {
    const color = hsvToRgb(((col / COLS) * 360 + this.hueShift * 360) % 360, 1, 1)
    MIDDLE_ROWS.forEach((baseRow) => {
      const row = baseRow + offset
      if (row >= 0 && row < ROWS) grid[row][col] = color
      const tail = Math.min(3, Math.abs(offset))
      for (let step = 1; step <= tail; step++) {
        const tailRow = baseRow + Math.sign(offset) * step
        if (tailRow >= 0 && tailRow < ROWS && tailRow !== row) {
          grid[tailRow][col] = dim(color, (1 - step / (tail + 1)) * 0.6)
        }
      }
    })
  }

  /** 4 곡률 주파수 계단: 무지개 배경이 아래에서 막대로 올라온다 (공식 Le) */
  private curvatureSteps(grid: MusicGrid, settings: MusicSettings) {
    const sensitivity = settings.amplitude / 100
    this.smoothed += (this.level - this.smoothed) * sensitivity
    const source = emptyGrid()
    paintBackground(source, settings.mode, this.backgroundContext(settings), 1)
    this.phase += settings.amplitude / 1000
    const level = Math.min(this.smoothed, 1)
    const heights = Array.from({ length: COLS }, (_, col) => {
      const t = col / COLS
      let shape =
        0.2 +
        0.3 * Math.cos(t * Math.PI) +
        Math.sin(this.phase * Math.PI * 1.8 + col * 0.7) * 0.2 +
        Math.sin(this.phase * Math.PI * 0.9 + col * 1.3) * 0.15 +
        Math.sin(this.phase * Math.PI * 2.3 + col * 0.4) * 0.1 +
        Math.sin(col * 2.1 + this.phase * 3.2) * 0.3
      shape = shape < 0.1 ? 0 : shape ** 1.5
      shape = Math.max(0, Math.min(1.2, shape))
      return Math.max(0, Math.floor(level * (settings.amplitude / 8) * shape * ROWS))
    })
    for (let row = 0; row < ROWS; row++) {
      const fromBottom = ROWS - 1 - row
      for (let col = 0; col < COLS; col++) if (fromBottom < heights[col]) grid[row][col] = source[row][col]
    }
  }
}

const SILENCE_FRAMES = 5
const ROW_WAVE_SMOOTHING = 0.2

/** 빛의 화살 모양 (6행 키보드용 공식 표, [행, 열]) */
const ARROW_CELLS: readonly (readonly [number, number])[] = [
  [0, 4], [0, 5], [0, 8], [0, 9],
  [1, 3], [1, 4], [1, 5], [1, 6], [1, 7], [1, 8], [1, 9], [1, 10],
  [2, 4], [2, 5], [2, 6], [2, 7], [2, 8],
  [3, 5], [3, 6], [3, 7],
  [4, 6], [4, 7],
]
