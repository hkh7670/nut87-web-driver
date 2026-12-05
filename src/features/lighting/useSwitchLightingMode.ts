import { useEffect } from 'react'
import { useDeviceStore } from '../../store/deviceStore.ts'
import { useLedEffectSaver } from './useLedEffectSaver.ts'

/** 공식처럼, 탭을 열 때 한 번 키보드 조명 모드를 그 탭의 모드로 바꾼다 */
export function useSwitchLightingMode(mode: number): void {
  const save = useLedEffectSaver()
  useEffect(() => {
    const ledEffect = useDeviceStore.getState().snapshot?.ledEffect
    if (ledEffect && ledEffect.mode !== mode) void save((current) => ({ ...current, mode }))
    // 탭을 열 때 한 번만 바꾼다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
