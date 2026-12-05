import { useEffect, useRef, useState } from 'react'
import { useDeviceStore } from '../../../store/deviceStore.ts'
import { useMusicSettingsStore } from '../../../store/musicSettingsStore.ts'
import { SystemAudioMeter } from './audioLevel.ts'
import { createFrameSender } from './frameSender.ts'
import { gridToEntries, type MusicGrid } from './musicGrid.ts'
import { MusicVisualizer } from './musicVisualizer.ts'

/** 공식과 같은 프레임 간격 */
const FRAME_INTERVAL_MS = 50

interface MusicSync {
  isRunning: boolean
  isStarting: boolean
  preview: MusicGrid | null
  start: () => Promise<void>
  stop: () => void
}

interface Session {
  meter: SystemAudioMeter
  timer: number
  dispose: () => void
}

/** 시스템 소리를 받아 프레임마다 시각화하고 키보드로 보낸다. 화면을 벗어나거나 전송이 실패하면 멈춘다. */
export function useMusicSync(onSendError: (error: unknown) => void): MusicSync {
  const [isRunning, setIsRunning] = useState(false)
  const [isStarting, setIsStarting] = useState(false)
  const [preview, setPreview] = useState<MusicGrid | null>(null)
  const sessionRef = useRef<Session | null>(null)
  const isStartingRef = useRef(false)
  const isMountedRef = useRef(true)
  const onErrorRef = useRef(onSendError)

  useEffect(() => {
    onErrorRef.current = onSendError
  }, [onSendError])

  const endSession = () => {
    const session = sessionRef.current
    sessionRef.current = null
    if (!session) return
    window.clearInterval(session.timer)
    session.dispose()
    session.meter.stop()
  }

  const stop = () => {
    endSession()
    if (!isMountedRef.current) return
    setIsRunning(false)
    setPreview(null)
  }

  const start = async () => {
    if (sessionRef.current || isStartingRef.current) return
    isStartingRef.current = true
    setIsStarting(true)
    const meter = new SystemAudioMeter()
    try {
      await meter.start(stop)
    } finally {
      isStartingRef.current = false
      if (isMountedRef.current) setIsStarting(false)
    }
    // 공유 창이 떠 있는 동안 화면을 떠났다면 바로 정리한다
    if (!isMountedRef.current) {
      meter.stop()
      return
    }
    const visualizer = new MusicVisualizer()
    const sender = createFrameSender(
      (grid: MusicGrid) => useDeviceStore.getState().sendMusicFrame(gridToEntries(grid)),
      (error) => {
        stop()
        onErrorRef.current(error)
      },
    )
    const timer = window.setInterval(() => {
      visualizer.updateLevel(meter.loudness())
      const grid = visualizer.render(useMusicSettingsStore.getState())
      setPreview(grid)
      sender.push(grid)
    }, FRAME_INTERVAL_MS)
    sessionRef.current = { meter, timer, dispose: sender.dispose }
    setIsRunning(true)
  }

  // 화면을 떠날 때 소리 수집과 전송을 멈춘다
  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      endSession()
    }
  }, [])

  return { isRunning, isStarting, preview, start, stop }
}
