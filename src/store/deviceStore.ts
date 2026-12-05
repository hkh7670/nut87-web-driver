import { create } from 'zustand'
import type { ConnectionType } from '../config/nut87.ts'
import type { GameMode } from '../hid/codecs/gameMode.ts'
import type { KeySlot } from '../hid/codecs/keymap.ts'
import type { LedEffect, Rgb } from '../hid/codecs/lighting.ts'
import type { DeviceMacro } from '../hid/codecs/macro.ts'
import type { FactoryResetType } from '../hid/commands.ts'
import {
  connectKeyboard,
  disconnectKeyboard,
  listenHidDisconnect,
  listenKeyboardNotifications,
  type ConnectedKeyboard,
} from '../hid/deviceManager.ts'
import { createEmulatedHid, type HidProvider } from '../hid/emulator/emulatedHid.ts'
import type { Nut87Emulator } from '../hid/emulator/nut87Emulator.ts'
import { FirmwareCorruptedError } from '../hid/errors.ts'
import type { DeviceSnapshot, GifUpload, KeymapLayer, MusicFrameEntry } from '../hid/nut87Client.ts'

export type DeviceStatus = 'disconnected' | 'connecting' | 'ready'

interface DeviceState {
  status: DeviceStatus
  keyboard: ConnectedKeyboard | null
  snapshot: DeviceSnapshot | null
  isDemo: boolean
  demoEmulator: Nut87Emulator | null
  isSleeping: boolean
  /** 2.4G: 동글이 '키보드 연결 끊김'을 알렸다 (절전·전원 꺼짐). 세션은 유지하고 깨어나면 다시 읽는다. */
  isLinkLost: boolean
  battery: number | null
  /** 마지막 연결 오류의 i18n 키 */
  lastError: string | null

  connect: (hid: HidProvider, mode: 'request' | 'reconnect') => Promise<void>
  /** 이미 권한을 준 키보드에 다시 연결한다. 페이지당 한 번만 시도해, 사용자가 연결을 해제하면 그대로 둔다. */
  autoReconnect: (hid: HidProvider) => Promise<void>
  connectDemo: (connection: ConnectionType) => Promise<void>
  disconnect: () => Promise<void>
  reload: () => Promise<void>
  setBattery: (battery: number) => void

  saveKeymap: (layer: KeymapLayer, slots: KeySlot[]) => Promise<void>
  saveLedEffect: (effect: LedEffect) => Promise<void>
  saveCustomLed: (colors: Rgb[]) => Promise<void>
  /** 앞선 조명 변경이 끝난 뒤의 값을 바탕으로 LED 효과를 바꾼다 (연달아 바꿔도 앞 변경이 사라지지 않는다) */
  updateLedEffect: (update: (current: LedEffect) => LedEffect) => Promise<void>
  /** updateLedEffect와 같은 방식으로 키별 색상을 바꾼다 */
  updateCustomLed: (update: (current: Rgb[]) => Rgb[]) => Promise<void>
  /** 키보드의 Fn 단축키로 바뀐 조명을 다시 읽어 맞춘다 (키보드가 변경을 알려주지 않는다) */
  refreshLedEffect: () => Promise<void>
  saveMacros: (macros: DeviceMacro[]) => Promise<void>
  saveGameMode: (mode: GameMode) => Promise<void>
  uploadGif: (gif: GifUpload, onProgress?: (percent: number) => void) => Promise<void>
  sendMusicFrame: (entries: readonly MusicFrameEntry[]) => Promise<void>
  /** 키보드에 지금 켜진 색을 읽는다. 2.4G는 함께 오는 배터리 잔량도 반영한다. */
  readLiveColors: (signal: AbortSignal) => Promise<Map<number, Rgb>>
  factoryReset: (type: (typeof FactoryResetType)[keyof typeof FactoryResetType]) => Promise<void>
}

/** 연결과 함께 등록한 리스너 해제 함수들 (직렬화할 수 없어 상태 밖에 둔다) */
let cleanups: (() => void)[] = []
let hasAttemptedAutoReconnect = false

/**
 * 보고율을 바꾸면 키보드가 USB 연결을 다시 맺는다 (확인 8, 실기기).
 * 그동안 끊김을 오류로 보지 않고, 새로 잡힌 장치에 자동으로 다시 연결한다.
 */
const REENUMERATION_TIMEOUT_MS = 10_000
const REENUMERATION_POLL_MS = 300
/** 쓰기가 응답을 받은 뒤에 연결이 끊길 수도 있어, 이 시간 동안은 끊김을 다시 잡히는 것으로 본다 */
const REENUMERATION_GRACE_MS = 5_000
let expectingReenumeration: ConnectedKeyboard | null = null
let reconnecting: Promise<void> | null = null
let currentHid: HidProvider | null = null

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const releaseListeners = () => {
  cleanups.forEach((cleanup) => cleanup())
  cleanups = []
}

const INITIAL = {
  status: 'disconnected' as DeviceStatus,
  keyboard: null,
  snapshot: null,
  isDemo: false,
  demoEmulator: null,
  isSleeping: false,
  isLinkLost: false,
  battery: null,
}

export const useDeviceStore = create<DeviceState>()((set, get) => {
  const requireKeyboard = (): ConnectedKeyboard => {
    const { keyboard } = get()
    if (!keyboard) throw new Error('Keyboard is not connected')
    return keyboard
  }

  /** await 뒤에도 같은 연결인지 확인한다. 그사이 연결이 끊기거나 바뀌었으면 결과를 버린다. */
  const isCurrent = (keyboard: ConnectedKeyboard) => get().keyboard === keyboard

  /** 장치에 쓴 뒤 성공했을 때만 스냅숏을 새 값으로 바꾼다 */
  const writeThenUpdate = async (write: (keyboard: ConnectedKeyboard) => Promise<void>, patch: Partial<DeviceSnapshot>) => {
    const keyboard = requireKeyboard()
    await write(keyboard)
    const { snapshot } = get()
    if (snapshot && isCurrent(keyboard)) set({ snapshot: { ...snapshot, ...patch } })
  }

  // 조명 변경은 하나씩 차례로 처리해, 각 변경이 앞 변경까지 반영된 스냅숏에서 계산되게 한다
  let lightingQueue: Promise<unknown> = Promise.resolve()
  const enqueueLighting = (task: () => Promise<void>): Promise<void> => {
    const run = lightingQueue.then(task)
    lightingQueue = run.catch(() => undefined)
    return run
  }
  const currentSnapshot = (): DeviceSnapshot => {
    const { snapshot } = get()
    if (!snapshot) throw new Error('Keyboard is not connected')
    return snapshot
  }

  /** 장치 쪽에서 연결이 끝났을 때: 리스너를 풀고 장치를 닫은 뒤 상태를 비운다 */
  const dropConnection = (keyboard: ConnectedKeyboard, errorKey: string | null) => {
    if (!isCurrent(keyboard)) return
    releaseListeners()
    set({ ...INITIAL, lastError: errorKey })
    disconnectKeyboard(keyboard).catch(() => undefined)
  }

  /** 끊긴 키보드가 새 HIDDevice로 다시 잡히기를 기다려 연결한다. 화면은 그대로 둔다. */
  const reconnectAfterReenumeration = (hid: HidProvider, previous: ConnectedKeyboard): Promise<void> => {
    reconnecting ??= (async () => {
      releaseListeners()
      await disconnectKeyboard(previous).catch(() => undefined)
      const deadline = Date.now() + REENUMERATION_TIMEOUT_MS
      while (isCurrent(previous) && Date.now() < deadline) {
        const next = await connectKeyboard(hid, 'reconnect').catch(() => null)
        if (next && next.control !== previous.control) {
          await attach(hid, next, get().demoEmulator, true)
          return
        }
        await delay(REENUMERATION_POLL_MS)
      }
      dropConnection(previous, 'errors.keyboardDisconnected')
      throw new Error('The keyboard did not reconnect')
    })().finally(() => {
      reconnecting = null
      if (expectingReenumeration === previous) expectingReenumeration = null
    })
    return reconnecting
  }

  const attach = async (
    hid: HidProvider,
    keyboard: ConnectedKeyboard,
    demoEmulator: Nut87Emulator | null,
    keepScreen = false,
  ) => {
    set({
      ...(keepScreen ? {} : { status: 'connecting' as DeviceStatus }),
      keyboard,
      isDemo: demoEmulator !== null,
      demoEmulator,
      lastError: null,
    })
    currentHid = hid
    // 초기화 중에 온 알림도 놓치지 않도록 리스너를 먼저 건다.
    cleanups.push(
      listenHidDisconnect(hid, keyboard.control, () =>
        expectingReenumeration === keyboard
          ? reconnectAfterReenumeration(hid, keyboard).catch(() => undefined)
          : dropConnection(keyboard, 'errors.keyboardDisconnected'),
      ),
      listenKeyboardNotifications(keyboard.control, (kind) => {
        if (!isCurrent(keyboard)) return
        if (kind === 'sleep') set({ isSleeping: true })
        else if (kind === 'disconnect') set({ isLinkLost: true })
        else if (kind === 'wake' && !get().isLinkLost) set({ isSleeping: false })
        // 깨어남(연결 끊김 뒤) 또는 리셋: 그사이 키보드에서 바뀐 값이 있을 수 있어 다시 읽는다
        else get().reload().catch(() => dropConnection(keyboard, 'errors.initFailed'))
      }),
    )
    try {
      const snapshot = await keyboard.client.initialize()
      if (!isCurrent(keyboard)) {
        // 초기화 중에 다른 연결로 바뀌었다: 이 장치는 더 쓰지 않으므로 닫는다.
        await disconnectKeyboard(keyboard)
        return
      }
      set({ status: 'ready', snapshot, battery: keyboard.model.connection === '2.4g' ? snapshot.deviceInfo.batteryLevel : null })
    } catch (error) {
      dropConnection(keyboard, error instanceof FirmwareCorruptedError ? 'errors.firmwareCorrupted' : 'errors.initFailed')
      throw error
    }
  }

  return {
    ...INITIAL,
    lastError: null,

    async connect(hid, mode) {
      await get().disconnect()
      set({ status: 'connecting', lastError: null })
      let keyboard: ConnectedKeyboard | null
      try {
        keyboard = await connectKeyboard(hid, mode)
      } catch (error) {
        set({ status: 'disconnected', lastError: 'errors.connectFailed' })
        throw error
      }
      if (!keyboard) {
        set({ status: 'disconnected' })
        return
      }
      await attach(hid, keyboard, null)
    },

    async autoReconnect(hid) {
      if (hasAttemptedAutoReconnect || get().status !== 'disconnected') return
      hasAttemptedAutoReconnect = true
      await get().connect(hid, 'reconnect')
    },

    async connectDemo(connection) {
      await get().disconnect()
      const { hid, emulator } = createEmulatedHid(connection, { reenumerateOnReportRateChange: true })
      const keyboard = await connectKeyboard(hid, 'request')
      if (!keyboard) throw new Error('Emulator did not provide a keyboard')
      await attach(hid, keyboard, emulator)
    },

    async disconnect() {
      const { keyboard } = get()
      releaseListeners()
      if (keyboard) await disconnectKeyboard(keyboard)
      set({ ...INITIAL, lastError: null })
    },

    async reload() {
      const keyboard = requireKeyboard()
      const snapshot = await keyboard.client.initialize()
      if (isCurrent(keyboard)) set({ snapshot, isLinkLost: false, isSleeping: false })
    },

    setBattery: (battery) => set({ battery }),

    saveKeymap: (layer, slots) =>
      writeThenUpdate((k) => k.client.writeKeymap(layer, slots), layer === 'base' ? { keymap: slots } : { fnKeymap: slots }),
    saveLedEffect: (effect) => writeThenUpdate((k) => k.client.writeLedEffect(effect), { ledEffect: effect }),
    saveCustomLed: (colors) => writeThenUpdate((k) => k.client.writeCustomLed(colors), { customLed: colors }),
    updateLedEffect: (update) =>
      enqueueLighting(() => get().saveLedEffect(update(currentSnapshot().ledEffect))),
    updateCustomLed: (update) =>
      enqueueLighting(() => get().saveCustomLed(update(currentSnapshot().customLed))),
    refreshLedEffect: () =>
      enqueueLighting(async () => {
        const keyboard = requireKeyboard()
        const ledEffect = await keyboard.client.readLedEffect()
        const { snapshot } = get()
        if (!snapshot || !isCurrent(keyboard)) return
        if (JSON.stringify(snapshot.ledEffect) === JSON.stringify(ledEffect)) return
        set({ snapshot: { ...snapshot, ledEffect } })
      }),
    saveMacros: (macros) => writeThenUpdate((k) => k.client.writeMacros(macros), { macros }),
    async saveGameMode(mode) {
      const keyboard = requireKeyboard()
      const current = get().snapshot?.gameMode
      const changesReportRate =
        current?.reportRateCode !== mode.reportRateCode || current?.wirelessReportRateHz !== mode.wirelessReportRateHz
      const write = () => writeThenUpdate((k) => k.client.writeGameMode(mode), { gameMode: mode })
      if (!changesReportRate || !currentHid) return write()

      const hid = currentHid
      expectingReenumeration = keyboard
      setTimeout(() => {
        if (expectingReenumeration === keyboard && !reconnecting) expectingReenumeration = null
      }, REENUMERATION_GRACE_MS)
      try {
        await write()
      } catch (error) {
        // 장치가 아직 열려 있으면 다시 잡히는 상황이 아니라 진짜 실패다
        if (keyboard.control.opened && !reconnecting) throw error
        if (isCurrent(keyboard)) await reconnectAfterReenumeration(hid, keyboard)
        else if (reconnecting) await reconnecting
      }
    },
    uploadGif: (gif, onProgress) => requireKeyboard().client.uploadGif(gif, onProgress),
    // 공식은 도트 매트릭스(ledConfig)가 없는 키보드에 레벨 0을 보낸다
    sendMusicFrame: (entries) => requireKeyboard().client.sendMusicFrame(entries, 0),

    async readLiveColors(signal) {
      const keyboard = requireKeyboard()
      const { colors, battery } = await keyboard.client.readLiveColors(signal)
      if (battery !== null && isCurrent(keyboard)) set({ battery })
      return colors
    },

    async factoryReset(type) {
      await requireKeyboard().client.factoryReset(type)
      await get().reload()
    },
  }
})
