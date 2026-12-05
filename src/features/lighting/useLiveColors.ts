import { useEffect, useState } from 'react'
import type { Rgb } from '../../hid/codecs/lighting.ts'
import { HidAbortError } from '../../hid/errors.ts'
import { useDeviceStore } from '../../store/deviceStore.ts'

/** 공식과 같이: 한 번 읽기가 끝나면 10ms 뒤에 다시 읽는다 */
const POLL_DELAY_MS = 10
/** 읽기에 실패하면 잠시 쉬었다가 다시 시도한다 (연결이 불안정할 때 계속 몰아치지 않도록) */
const RETRY_DELAY_MS = 1000

/** 키보드에 지금 켜진 색을 계속 읽는다. 화면을 떠나면 멈춘다. */
export function useLiveColors(): ReadonlyMap<number, Rgb> | null {
  const [colors, setColors] = useState<ReadonlyMap<number, Rgb> | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let timer: number | undefined
    const poll = async () => {
      let delay = POLL_DELAY_MS
      try {
        const next = await useDeviceStore.getState().readLiveColors(controller.signal)
        if (!controller.signal.aborted) setColors(next)
      } catch (error) {
        if (error instanceof HidAbortError || controller.signal.aborted) return
        delay = RETRY_DELAY_MS
      }
      if (!controller.signal.aborted) timer = window.setTimeout(poll, delay)
    }
    timer = window.setTimeout(poll, POLL_DELAY_MS)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [])

  return colors
}
