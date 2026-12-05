import { colorParam, numberParam, type AiPreset } from './aiPreset.ts'

interface Rocket {
  x: number
  y: number
  vx: number
  vy: number
  targetY: number
  hue: number
  age: number
  duration: number
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  hue: number
  alpha: number
  decay: number
}

interface FireworksState {
  rockets: Rocket[]
  particles: Particle[]
  spawnTimer: number
  trail: OffscreenCanvas | null
}

const MAX_PARTICLES = 600
const MAX_DELTA_MS = 50

function stroke(
  context: OffscreenCanvasRenderingContext2D,
  color: string,
  width: number,
  from: [number, number],
  to: [number, number],
) {
  context.strokeStyle = color
  context.lineWidth = width
  context.beginPath()
  context.moveTo(from[0], from[1])
  context.lineTo(to[0], to[1])
  context.stroke()
}

/** 무지개 불꽃놀이: 밤하늘에 터지는 불꽃 (공식 rainbow-fireworks). 잔상을 남기려고 별도 캔버스에 누적해 그린다. */
export const rainbowFireworks: AiPreset<FireworksState> = {
  id: 'rainbow-fireworks',
  icon: '🎆',
  params: [
    { key: 'fireworkInterval', type: 'slider', min: 100, max: 1500, step: 50, default: 450 },
    { key: 'particleCount', type: 'slider', min: 100, max: 300, step: 10, default: 220 },
    { key: 'particleSize', type: 'slider', min: 1, max: 8, step: 0.5, default: 3.5 },
    { key: 'explosionPower', type: 'slider', min: 4, max: 15, step: 0.5, default: 9 },
    { key: 'gravity', type: 'slider', min: 0, max: 8, step: 0.5, default: 3 },
    { key: 'glowSpread', type: 'slider', min: 1, max: 6, step: 0.5, default: 3.5 },
    { key: 'trailDecay', type: 'slider', min: 0.05, max: 0.4, step: 0.01, default: 0.09 },
    { key: 'bgColor', type: 'color', default: '#000000' },
    { key: 'brightness', type: 'slider', min: 0, max: 100, step: 1, default: 100 },
  ],
  initialize: () => ({ rockets: [], particles: [], spawnTimer: 0, trail: null }),
  render({ context: target, width, height }, state, deltaTime, params) {
    const dt = Math.min(deltaTime, MAX_DELTA_MS) * 0.001
    const interval = numberParam(params, 'fireworkInterval', 450) * 0.001
    const count = Math.round(numberParam(params, 'particleCount', 220))
    const size = numberParam(params, 'particleSize', 3.5)
    const power = numberParam(params, 'explosionPower', 9)
    const gravity = numberParam(params, 'gravity', 3) * 20
    const glow = numberParam(params, 'glowSpread', 3.5)
    const decay = numberParam(params, 'trailDecay', 0.09)
    const background = colorParam(params, 'bgColor', '#000000')
    const light = numberParam(params, 'brightness', 100) / 100

    state.trail ??= new OffscreenCanvas(width, height)
    const context = state.trail.getContext('2d')
    if (!context) return
    context.fillStyle = background === '#000000' ? `rgba(0, 0, 0, ${decay})` : background
    context.globalCompositeOperation = 'source-over'
    context.fillRect(0, 0, width, height)

    state.spawnTimer += dt
    if (state.spawnTimer >= interval) {
      state.spawnTimer = 0
      const targetX = width * 0.15 + width * 0.7 * Math.random()
      const targetY = height * 0.1 + height * 0.45 * Math.random()
      const startX = targetX + (Math.random() - 0.5) * 150
      const duration = 0.7 + Math.random() * 0.5
      state.rockets.push({
        x: startX,
        y: height,
        vx: (targetX - startX) / duration,
        vy: (targetY - height) / duration - 0.5 * gravity * duration,
        targetY,
        hue: Math.random() * 360,
        age: 0,
        duration,
      })
    }

    context.globalCompositeOperation = 'screen'
    for (let i = state.rockets.length - 1; i >= 0; i--) {
      const rocket = state.rockets[i]
      rocket.vy += gravity * dt
      rocket.x += rocket.vx * dt
      rocket.y += rocket.vy * dt
      rocket.age += dt
      const head: [number, number] = [rocket.x, rocket.y]
      stroke(context, `hsla(${rocket.hue}, 100%, ${65 * light}%, 0.3)`, size * glow, [rocket.x - rocket.vx * dt, rocket.y - rocket.vy * dt], head)
      stroke(context, `hsla(${rocket.hue}, 100%, ${85 * light}%, 1)`, size, [rocket.x - rocket.vx * dt * 0.5, rocket.y - rocket.vy * dt * 0.5], head)
      if (rocket.y > rocket.targetY && rocket.age < rocket.duration) continue
      const hue = Math.random() * 360
      const isRainbow = Math.random() > 0.1
      if (state.particles.length + count <= MAX_PARTICLES) {
        for (let p = 0; p < count; p++) {
          const angle = Math.random() * Math.PI * 2
          const speed = (0.3 + Math.random() * 0.7) * power * 45
          state.particles.push({
            x: rocket.x,
            y: rocket.y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            hue: isRainbow ? (hue + (p / count) * 360) % 360 : hue,
            alpha: 1,
            decay: 0.35 + Math.random() * 0.45,
          })
        }
      }
      state.rockets.splice(i, 1)
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const particle = state.particles[i]
      particle.vy += gravity * 0.35 * dt
      particle.vx *= Math.exp(-0.6 * dt)
      particle.vy *= Math.exp(-0.6 * dt)
      particle.x += particle.vx * dt
      particle.y += particle.vy * dt
      particle.alpha -= particle.decay * dt
      if (particle.alpha <= 0) {
        state.particles.splice(i, 1)
        continue
      }
      const head: [number, number] = [particle.x, particle.y]
      const tail = (k: number): [number, number] => [particle.x - particle.vx * dt * k, particle.y - particle.vy * dt * k]
      stroke(context, `hsla(${particle.hue}, 100%, ${50 * light}%, ${particle.alpha * 0.15})`, size * glow * 2, tail(0.8), head)
      stroke(context, `hsla(${particle.hue}, 100%, ${65 * light}%, ${particle.alpha * 0.4})`, size * glow, tail(0.5), head)
      stroke(context, `hsla(${particle.hue}, 100%, ${90 * light}%, ${particle.alpha})`, size, tail(0.3), head)
    }
    target.drawImage(state.trail, 0, 0)
  },
}
