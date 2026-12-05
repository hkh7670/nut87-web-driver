import { colorParam, easeInOut, numberParam, type AiCanvas, type AiPreset } from './aiPreset.ts'

const LOVE_LETTERS = ['L', 'O', 'V', 'E'] as const
const HEART_ENTER_TIME = 1.2
const HEART_EXIT_TIME = 1.2
/** 마지막 물결 장면 길이(초) */
const WAVE_SCENE_TIME = 4.5
const MAX_DELTA_MS = 50

const PARAMS = [
  { key: 'loveGlobalSpeed', min: 1, max: 10, step: 1, default: 2 },
  { key: 'loveScrollTime', min: 0.8, max: 4, step: 0.1, default: 1.5 },
  { key: 'loveHoldTime', min: 0.5, max: 3, step: 0.1, default: 1.5 },
  { key: 'loveFadeTime', min: 0.5, max: 3, step: 0.1, default: 1.2 },
  { key: 'loveOffsetRight', min: 0, max: 80, step: 1, default: 16 },
  { key: 'loveOffsetDown', min: 0, max: 35, step: 1, default: 12 },
  { key: 'loveFontSize', min: 28, max: 60, step: 1, default: 42 },
  { key: 'loveVerticalStretch', min: 100, max: 180, step: 5, default: 135 },
  { key: 'loveLetterSpace', min: 5, max: 35, step: 1, default: 22 },
  { key: 'heartMoveRate', min: 0.8, max: 8, step: 0.2, default: 1.2 },
  { key: 'heartSpawnGap', min: 1.2, max: 5, step: 0.1, default: 3 },
  { key: 'heartHoldTime', min: 0.6, max: 3, step: 0.1, default: 1.8 },
  { key: 'singleGroupHeartNum', min: 3, max: 10, step: 1, default: 5 },
  { key: 'scrollHeartSize', min: 10, max: 55, step: 1, default: 36 },
  { key: 'curtainOpenTime', min: 2, max: 8, step: 0.2, default: 4.5 },
  { key: 'whiteScreenHold', min: 0.5, max: 4, step: 0.1, default: 1.5 },
  { key: 'curtainCloseTime', min: 2, max: 8, step: 0.2, default: 4.5 },
  { key: 'waveLineSpeed', min: 0.5, max: 5, step: 0.1, default: 2.2 },
  { key: 'waveLineAmplitude', min: 5, max: 40, step: 1, default: 18 },
  { key: 'waveLineFrequency', min: 1, max: 8, step: 0.5, default: 4.5 },
  { key: 'waveLineHeight', min: 35, max: 70, step: 1, default: 52 },
  { key: 'centerHeartSize', min: 12, max: 48, step: 1, default: 28 },
  { key: 'centerHeartPulse', min: 0, max: 18, step: 1, default: 10 },
  { key: 'centerHeartFollowWave', min: 0, max: 25, step: 1, default: 14 },
] as const

/** 하트 모양 (공식과 같은 베지어 곡선) */
function fillHeart(context: CanvasRenderingContext2D, x: number, y: number, size: number) {
  context.beginPath()
  context.moveTo(x, y + size * 0.3)
  context.bezierCurveTo(x - size, y - size * 0.6, x - size, y - size, x, y - size * 0.4)
  context.bezierCurveTo(x + size, y - size, x + size, y - size * 0.6, x, y + size * 0.3)
  context.fill()
}

function heartGradient(context: CanvasRenderingContext2D, x: number, y: number, radius: number, hue: number) {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius)
  gradient.addColorStop(0, `hsl(${hue}, 100%, 70%)`)
  gradient.addColorStop(0.5, `hsl(${(hue + 60) % 360}, 100%, 60%)`)
  gradient.addColorStop(1, `hsl(${(hue + 120) % 360}, 100%, 45%)`)
  return gradient
}

/**
 * 하트 파동: LOVE 글자 → 지나가는 하트들 → 흰 커튼 열림/닫힘 → 물결 위에서 뛰는 하트를 반복한다
 * (공식 wave-center-heart-pulse).
 */
export const waveHeart: AiPreset<{ totalTime: number }> = {
  id: 'wave-center-heart-pulse',
  icon: '❤️',
  params: [
    ...PARAMS.map((param) => ({ ...param, type: 'slider' as const })),
    { key: 'darkBgColor', type: 'color', default: '#0a0a0a' },
  ],
  initialize: () => ({ totalTime: 0 }),
  render(canvas, state, deltaTime, params) {
    state.totalTime += Math.min(deltaTime, MAX_DELTA_MS)
    const p = (key: (typeof PARAMS)[number]['key']) =>
      numberParam(params, key, PARAMS.find((param) => param.key === key)!.default)
    const background = colorParam(params, 'darkBgColor', '#0a0a0a')
    const { context, width, height } = canvas

    const loveTime = p('loveScrollTime') + p('loveHoldTime') + p('loveFadeTime')
    const heartsEnd =
      loveTime + ((p('singleGroupHeartNum') - 1) * p('heartSpawnGap') + HEART_ENTER_TIME + p('heartHoldTime') + HEART_EXIT_TIME)
    const openEnd = heartsEnd + p('curtainOpenTime')
    const whiteEnd = openEnd + p('whiteScreenHold')
    const closeEnd = whiteEnd + p('curtainCloseTime')
    const cycle = closeEnd + WAVE_SCENE_TIME
    const time = ((state.totalTime * 0.001) * p('loveGlobalSpeed')) % cycle
    const hue = (time * 40) % 360

    context.fillStyle = background
    context.fillRect(0, 0, width, height)
    context.textAlign = 'center'

    if (time < loveTime) drawLove(canvas, time, hue, p)
    if (time >= loveTime && time < heartsEnd) drawPassingHearts(canvas, time - loveTime, hue, p)
    if (time >= heartsEnd && time < openEnd) {
      const half = (width / 2) * easeInOut((time - heartsEnd) / p('curtainOpenTime'))
      context.fillStyle = '#ffffff'
      context.fillRect(width / 2 - half, 0, half, height)
      context.fillRect(width / 2, 0, half, height)
    }
    if (time >= openEnd && time < whiteEnd) {
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, width, height)
    }
    if (time >= whiteEnd && time < closeEnd) {
      const half = (width / 2) * (1 - easeInOut((time - whiteEnd) / p('curtainCloseTime')))
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, width / 2 - half, height)
      context.fillRect(width / 2 + half, 0, width - (width / 2 + half), height)
    }
    if (time >= closeEnd) drawWave(canvas, time - closeEnd, hue, p)
  },
}

type ParamReader = (key: (typeof PARAMS)[number]['key']) => number

function drawLove({ context, width, height }: AiCanvas, time: number, hue: number, p: ParamReader) {
  let alpha = 1
  let progress = 1
  let bounce = 0
  if (time < p('loveScrollTime')) {
    progress = time / p('loveScrollTime')
    bounce = Math.sin(progress * Math.PI) * 0.035
  } else if (time > p('loveScrollTime') + p('loveHoldTime')) {
    alpha = 1 - (time - (p('loveScrollTime') + p('loveHoldTime'))) / p('loveFadeTime')
  }
  const startX = width * 0.12 + p('loveOffsetRight') - (1 - easeInOut(progress)) * width * 0.35 + bounce * width
  const baseY = height / 2 + (p('loveOffsetDown') / 100) * height
  const spacing = (p('loveLetterSpace') / 100) * width
  context.font = `bold ${(p('loveFontSize') / 100) * Math.min(width, height)}px sans-serif`
  context.save()
  LOVE_LETTERS.forEach((letter, index) => {
    context.fillStyle = `hsl(${(hue + index * 45) % 360}, 100%, 65%)`
    context.globalAlpha = alpha
    context.translate(startX + index * spacing, baseY)
    context.scale(1, p('loveVerticalStretch') / 100)
    context.fillText(letter, 0, 0)
    context.resetTransform()
  })
  context.restore()
  context.globalAlpha = 1
}

function drawPassingHearts({ context, width, height }: AiCanvas, elapsed: number, hue: number, p: ParamReader) {
  const size = (p('scrollHeartSize') / 100) * Math.min(width, height)
  const startX = -size * 1.4
  const distance = width + size * 1.4 - startX
  for (let index = 0; index < p('singleGroupHeartNum'); index++) {
    const local = elapsed - index * p('heartSpawnGap')
    if (local < 0) continue
    const enter = Math.min(1, ((p('heartMoveRate') / 3) * local) / HEART_ENTER_TIME)
    const exitStart = HEART_ENTER_TIME + p('heartHoldTime')
    const exit = local > exitStart ? Math.min(1, (local - exitStart) / HEART_EXIT_TIME) : 0
    const x = startX + easeInOut(enter) * distance + Math.sin(enter * Math.PI) * 0.035 * width
    const scale = 0.97 + Math.sin(enter * Math.PI) * 0.08
    context.globalAlpha = enter * (1 - exit)
    context.fillStyle = heartGradient(context, x, height / 2, size * scale, (hue + index * 40) % 360)
    fillHeart(context, x, height / 2, size * scale)
  }
  context.globalAlpha = 1
}

function drawWave({ context, width, height }: AiCanvas, elapsed: number, hue: number, p: ParamReader) {
  const lineY = (p('waveLineHeight') / 100) * height
  const amplitude = (p('waveLineAmplitude') / 100) * height
  const line = context.createLinearGradient(0, lineY - amplitude, width, lineY + amplitude)
  line.addColorStop(0, `hsl(${hue}, 100%, 60%)`)
  line.addColorStop(0.5, `hsl(${(hue + 90) % 360}, 100%, 60%)`)
  line.addColorStop(1, `hsl(${(hue + 180) % 360}, 100%, 60%)`)
  context.strokeStyle = line
  context.lineWidth = Math.max(3, width * 0.008)
  context.beginPath()
  for (let x = 0; x <= width; x += 2) {
    const y = lineY + Math.sin((x / width) * Math.PI * p('waveLineFrequency') + elapsed * p('waveLineSpeed')) * amplitude
    if (x === 0) context.moveTo(x, y)
    else context.lineTo(x, y)
  }
  context.stroke()
  const follow = Math.sin(elapsed * p('waveLineSpeed') * 1.5) * (p('centerHeartFollowWave') / 100) * height
  const radius =
    (p('centerHeartSize') / 100) * Math.min(width, height) + Math.sin(elapsed * 4) * (p('centerHeartPulse') / 100) * height
  const y = height / 2 + follow
  context.fillStyle = heartGradient(context, width / 2, y, radius, hue)
  fillHeart(context, width / 2, y, radius)
}
