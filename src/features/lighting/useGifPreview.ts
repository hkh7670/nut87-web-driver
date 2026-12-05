import { useEffect, useState } from 'react'
import { gifFrameCount, type GifEffect } from './gifLighting.ts'

/** 공식 미리보기와 같은 프레임 간격: (106 - 속도) x 10ms */
const PREVIEW_MS_PER_DELAY = 10
const DELAY_BASE = 106

/** 지금 보여 줄 GIF 프레임 번호. GIF가 바뀌면 처음 프레임부터 다시 센다. */
export function useGifPreviewFrame(gif: GifEffect | undefined): number {
  const [tick, setTick] = useState({ gifId: '', count: 0 })
  const frames = gif ? gifFrameCount(gif) : 0
  const gifId = gif?.gifId ?? ''
  const intervalMs = Math.max(1, DELAY_BASE - (gif?.speed ?? 0)) * PREVIEW_MS_PER_DELAY

  useEffect(() => {
    if (frames <= 1) return
    const timer = window.setInterval(
      () => setTick((current) => (current.gifId === gifId ? { gifId, count: current.count + 1 } : { gifId, count: 1 })),
      intervalMs,
    )
    return () => window.clearInterval(timer)
  }, [gifId, frames, intervalMs])

  return tick.gifId === gifId && frames > 0 ? tick.count % frames : 0
}
