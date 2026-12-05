import type { AiCanvas, AiParam, AiParamValues, AiPreset } from './aiPreset.ts'
import { rainbowFireworks } from './rainbowFireworks.ts'
import { rainbowGradient } from './rainbowGradient.ts'
import { waveHeart } from './waveHeart.ts'

export type AiRenderer = (canvas: AiCanvas, deltaTime: number, params: AiParamValues) => void

/** 상태 타입을 감춘 프리셋. createRenderer를 부를 때마다 처음부터 시작한다. */
export interface AiPresetEntry {
  id: string
  icon: string
  params: readonly AiParam[]
  createRenderer: () => AiRenderer
}

function entry<State>(preset: AiPreset<State>): AiPresetEntry {
  return {
    id: preset.id,
    icon: preset.icon,
    params: preset.params,
    createRenderer: () => {
      const state = preset.initialize()
      return (canvas, deltaTime, params) => preset.render(canvas, state, deltaTime, params)
    },
  }
}

/** 공식 내장 프리셋과 같은 순서. 사용자 코드 가져오기는 지원하지 않는다 (임의 코드 실행 방지). */
export const AI_PRESETS: readonly AiPresetEntry[] = [entry(rainbowGradient), entry(rainbowFireworks), entry(waveHeart)]
