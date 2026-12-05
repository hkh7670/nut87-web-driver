import { numberParam, type AiPreset } from './aiPreset.ts'

/** 무지개 그라데이션: 화면 전체에 흐르는 무지개 (공식 rainbow-gradient-ambient) */
export const rainbowGradient: AiPreset<{ offset: number }> = {
  id: 'rainbow-gradient-ambient',
  icon: '🌈',
  params: [
    { key: 'speed', type: 'slider', min: 0, max: 10, step: 0.1, default: 2 },
    { key: 'angle', type: 'slider', min: 0, max: 360, step: 1, default: 45 },
    { key: 'hueSegments', type: 'slider', min: 2, max: 10, step: 1, default: 6 },
    { key: 'brightness', type: 'slider', min: 0, max: 100, step: 1, default: 100 },
  ],
  initialize: () => ({ offset: 0 }),
  render({ context, width, height }, state, deltaTime, params) {
    const brightness = numberParam(params, 'brightness', 100) / 100
    const segments = Math.round(numberParam(params, 'hueSegments', 6))
    if (brightness <= 0) return
    state.offset += deltaTime * 0.001 * numberParam(params, 'speed', 2)
    const angle = (numberParam(params, 'angle', 45) * Math.PI) / 180
    const half = (Math.abs(width * Math.cos(angle)) + Math.abs(height * Math.sin(angle))) / 2
    const dx = Math.cos(angle) * half
    const dy = Math.sin(angle) * half
    const gradient = context.createLinearGradient(width / 2 - dx, height / 2 - dy, width / 2 + dx, height / 2 + dy)
    const lightness = 50 * brightness
    const step = 1 / (segments - 1)
    for (let i = 0; i < segments; i++) {
      const stop = i * step
      gradient.addColorStop(stop, `hsl(${(stop * 360 + state.offset * 50) % 360}, 100%, ${lightness}%)`)
    }
    context.fillStyle = gradient
    context.fillRect(0, 0, width, height)
  },
}
