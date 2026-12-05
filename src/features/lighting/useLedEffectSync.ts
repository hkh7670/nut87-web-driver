import { useEffect } from 'react'
import { useDeviceStore } from '../../store/deviceStore.ts'

/** Fn+\ 같은 키보드 단축키로 바뀐 조명을 화면에 반영하는 간격 */
export const LED_SYNC_INTERVAL_MS = 2000

/** 조명 화면이 보이는 동안 키보드의 조명 설정을 주기적으로 다시 읽는다 */
export function useLedEffectSync(): void {
  const refreshLedEffect = useDeviceStore((s) => s.refreshLedEffect)
  const isPaused = useDeviceStore((s) => s.isLinkLost || s.isSleeping)

  useEffect(() => {
    if (isPaused) return
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      // 읽기 실패는 다음 주기에 다시 시도한다. 화면에 오류를 띄우면 2초마다 반복되므로 알리지 않는다.
      refreshLedEffect().catch(() => undefined)
    }
    refresh()
    const timer = setInterval(refresh, LED_SYNC_INTERVAL_MS)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [refreshLedEffect, isPaused])
}
