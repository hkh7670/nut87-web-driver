import { useEffect } from 'react'
import { useDeviceStore } from '../../store/deviceStore.ts'

/** 키를 눌러 깨운 뒤 키보드가 수신기와 다시 연결될 때까지 기다리는 시간 */
const RELINK_DELAY_MS = 1000

/**
 * 2.4G 키보드는 절전에서 깨어날 때 알림을 보내지 않는다 (확인 8, 실기기).
 * 연결이 끊긴 동안 이 창에서 키 입력이 들어오면 키보드가 깨어난 것으로 보고 다시 읽는다.
 * 실패하면 안내가 그대로 남고, 다음 키 입력이나 "다시 불러오기"로 다시 시도한다.
 */
export function useReloadOnKeyPress(relinkDelayMs = RELINK_DELAY_MS): void {
  const isLinkLost = useDeviceStore((s) => s.isLinkLost)
  const reload = useDeviceStore((s) => s.reload)

  useEffect(() => {
    if (!isLinkLost) return
    let timer: ReturnType<typeof setTimeout> | null = null
    let isReloading = false
    const handleKeyDown = () => {
      if (timer !== null || isReloading) return
      timer = setTimeout(() => {
        timer = null
        isReloading = true
        reload()
          .catch(() => undefined)
          .finally(() => {
            isReloading = false
          })
      }, relinkDelayMs)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      if (timer !== null) clearTimeout(timer)
    }
  }, [isLinkLost, reload, relinkDelayMs])
}
