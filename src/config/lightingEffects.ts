/** 메인 백라이트 효과 목록 (공식 lighting 기본 목록 + NUT87 전용 23/24/25). 이름은 i18n `effects.<value>`. */
export interface LightingEffectDef {
  value: number
  hasSpeed: boolean
  /** 방향 화살표 위치. top 효과는 방향 값 2/3, left 효과는 0/1을 쓴다 */
  direction: 'top' | 'left' | null
  /** 색상(단색/RGB)을 고를 수 있는 효과 */
  hasColor: boolean
  /** 효과를 고를 때 넣는 방향 값 (공식 directionValue ?? 0) */
  defaultDirection: number
  /** 이름 i18n 키 (공식 lighting_icon 번호) */
  nameKey: string
}

export const CUSTOM_LIGHTING_MODE = 128
export const LIGHTING_OFF_MODE = 0
export const GIF_LIGHTING_MODE = 255

/** 공식 이름 키 번호가 효과 번호와 다른 것들 */
const NAME_KEY_OVERRIDES: Readonly<Record<number, number>> = { 23: 21, 24: 22, 25: 23, 128: 20 }
const DEFAULT_DIRECTIONS: Readonly<Record<number, number>> = { 10: 3 }

const effect = (
  value: number,
  hasSpeed: boolean,
  hasColor: boolean,
  direction: LightingEffectDef['direction'] = null,
): LightingEffectDef => ({
  value,
  hasSpeed,
  hasColor,
  direction,
  defaultDirection: DEFAULT_DIRECTIONS[value] ?? 0,
  nameKey: `lighting_icon${NAME_KEY_OVERRIDES[value] ?? value}`,
})

export const LIGHTING_EFFECTS: readonly LightingEffectDef[] = [
  effect(1, false, true),
  effect(2, true, true),
  effect(3, true, true),
  effect(4, true, true),
  effect(5, true, true),
  effect(6, true, false),
  effect(7, true, true),
  effect(8, true, false),
  effect(9, true, true),
  effect(10, true, true, 'top'),
  effect(11, true, true, 'left'),
  effect(12, true, true, 'left'),
  effect(13, true, true),
  effect(14, true, true),
  effect(15, true, true),
  effect(16, true, true, 'left'),
  effect(17, true, true),
  effect(18, true, true, 'left'),
  effect(19, true, true),
  effect(23, true, false, 'left'),
  effect(24, true, true),
  effect(25, true, true, 'left'),
  effect(CUSTOM_LIGHTING_MODE, false, true),
]

/** 효과의 방향 버튼 두 개가 쓰는 값 [앞, 뒤] */
export function directionValues(direction: NonNullable<LightingEffectDef['direction']>): [number, number] {
  return direction === 'top' ? [2, 3] : [1, 0]
}
