/** AI 조명 프리셋: 캔버스에 그린 애니메이션을 키 위치대로 샘플링해 키보드로 보낸다 (공식 구조와 같다) */
export interface AiSliderParam {
  key: string
  type: 'slider'
  min: number
  max: number
  step: number
  default: number
}

export interface AiColorParam {
  key: string
  type: 'color'
  default: string
}

export type AiParam = AiSliderParam | AiColorParam
export type AiParamValues = Readonly<Record<string, number | string>>

export interface AiCanvas {
  context: CanvasRenderingContext2D
  width: number
  height: number
}

export interface AiPreset<State> {
  id: string
  icon: string
  params: readonly AiParam[]
  initialize: () => State
  /** deltaTime은 직전 프레임과의 간격(ms)이다 */
  render: (canvas: AiCanvas, state: State, deltaTime: number, params: AiParamValues) => void
}

export function defaultParams(params: readonly AiParam[]): Record<string, number | string> {
  return Object.fromEntries(params.map((param) => [param.key, param.default]))
}

export const numberParam = (params: AiParamValues, key: string, fallback: number): number => {
  const value = params[key]
  return typeof value === 'number' ? value : fallback
}

export const colorParam = (params: AiParamValues, key: string, fallback: string): string => {
  const value = params[key]
  return typeof value === 'string' ? value : fallback
}

/** 공식 easeInOutQuad */
export const easeInOut = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
