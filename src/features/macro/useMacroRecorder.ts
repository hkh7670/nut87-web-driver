import { useEffect, useRef, useState } from 'react'
import { NUT87_KEYS } from '../../config/nut87.ts'
import type { RecordedEvent } from './macroLogic.ts'

const HID_BY_CODE = new Map(NUT87_KEYS.filter((key) => key.code).map((key) => [key.code, key.hid]))

interface MacroRecorder {
  isRecording: boolean
  events: readonly RecordedEvent[]
  start: () => void
  /** 녹화를 끝내고 녹화한 이벤트를 돌려준다 */
  stop: () => readonly RecordedEvent[]
}

/**
 * 키보드 입력을 녹화한다. 녹화 중에는 브라우저 단축키가 동작하지 않도록 입력을 가로챈다.
 * 같은 키를 누르고 있어 반복되는 입력은 한 번만 기록한다.
 */
export function useMacroRecorder(onUnsupportedKey: () => void): MacroRecorder {
  const [events, setEvents] = useState<readonly RecordedEvent[]>([])
  const [isRecording, setIsRecording] = useState(false)
  const eventsRef = useRef<readonly RecordedEvent[]>([])
  const onUnsupportedRef = useRef(onUnsupportedKey)

  useEffect(() => {
    onUnsupportedRef.current = onUnsupportedKey
  }, [onUnsupportedKey])

  useEffect(() => {
    if (!isRecording) return
    const pressed = new Set<number>()
    const record = (event: KeyboardEvent, isPress: boolean) => {
      event.preventDefault()
      event.stopPropagation()
      const code = HID_BY_CODE.get(event.code)
      if (code === undefined) {
        if (isPress) onUnsupportedRef.current()
        return
      }
      if (isPress === pressed.has(code)) return
      if (isPress) pressed.add(code)
      else pressed.delete(code)
      eventsRef.current = [...eventsRef.current, { code, isPress, time: event.timeStamp }]
      setEvents(eventsRef.current)
    }
    const onKeyDown = (event: KeyboardEvent) => record(event, true)
    const onKeyUp = (event: KeyboardEvent) => record(event, false)
    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('keyup', onKeyUp, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('keyup', onKeyUp, true)
    }
  }, [isRecording])

  const start = () => {
    eventsRef.current = []
    setEvents([])
    setIsRecording(true)
  }
  const stop = () => {
    setIsRecording(false)
    const recorded = eventsRef.current
    eventsRef.current = []
    setEvents([])
    return recorded
  }

  return { isRecording, events, start, stop }
}
