import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createEmulatedHid } from '../hid/emulator/emulatedHid.ts'
import { useDeviceStore } from './deviceStore.ts'

const store = () => useDeviceStore.getState()

beforeEach(async () => {
  await store().disconnect()
})

describe('deviceStore connection', () => {
  it('connects in demo mode and loads a snapshot', async () => {
    await store().connectDemo('usb')

    expect(store().status).toBe('ready')
    expect(store().isDemo).toBe(true)
    expect(store().snapshot?.deviceInfo.version).toBe('1.20')
    expect(store().keyboard?.diagnostics.productName).toBe('NUT87')
  })

  it('stays disconnected when no keyboard is selected', async () => {
    const { hid } = createEmulatedHid('usb')
    hid.requestDevice = async () => []

    await store().connect(hid, 'request')

    expect(store().status).toBe('disconnected')
    expect(store().snapshot).toBeNull()
  })

  it('clears state on disconnect', async () => {
    await store().connectDemo('usb')

    await store().disconnect()

    expect(store().status).toBe('disconnected')
    expect(store().keyboard).toBeNull()
  })
})

describe('deviceStore writes', () => {
  it('writes a keymap and keeps the new slots in the snapshot', async () => {
    await store().connectDemo('usb')
    const slots = store().snapshot!.keymap.map((s, i) => (i === 49 ? ({ page: 'KEYBOARD', modifier: 0, code: 5 } as const) : s))

    await store().saveKeymap('base', slots)

    expect(store().snapshot?.keymap[49]).toEqual({ page: 'KEYBOARD', modifier: 0, code: 5 })
    expect(await store().keyboard!.client.readKeymap('base')).toEqual(slots)
  })

  it('does not touch the snapshot when a write fails', async () => {
    await store().connectDemo('usb')
    const before = store().snapshot
    const client = store().keyboard!.client
    client.writeLedEffect = async () => {
      throw new Error('boom')
    }

    await expect(store().saveLedEffect({ ...before!.ledEffect, brightness: 1 })).rejects.toThrow('boom')
    expect(store().snapshot).toBe(before)
  })
})

describe('deviceStore lighting updates', () => {
  it('applies quick successive effect changes on top of each other', async () => {
    await store().connectDemo('usb')

    // 앞의 쓰기가 끝나기 전에 다음 변경을 시작한다
    await Promise.all([
      store().updateLedEffect((current) => ({ ...current, brightness: 2 })),
      store().updateLedEffect((current) => ({ ...current, speed: 5 })),
    ])

    expect(store().snapshot?.ledEffect).toMatchObject({ brightness: 2, speed: 5 })
    expect(await store().keyboard!.client.readLedEffect()).toMatchObject({ brightness: 2, speed: 5 })
  })

  it('picks up lighting changed on the keyboard itself (Fn shortcuts)', async () => {
    await store().connectDemo('usb')
    const before = store().snapshot!.ledEffect
    // 드라이버를 거치지 않고 키보드 쪽 값만 바뀐 상황
    await store().keyboard!.client.writeLedEffect({ ...before, brightness: before.brightness === 1 ? 2 : 1 })

    await store().refreshLedEffect()

    expect(store().snapshot?.ledEffect.brightness).toBe(before.brightness === 1 ? 2 : 1)
  })

  it('keeps both colors when two keys are painted quickly', async () => {
    await store().connectDemo('usb')
    const paint = (slot: number, r: number) =>
      store().updateCustomLed((current) => current.map((color, i) => (i === slot ? { r, g: 0, b: 0 } : color)))

    await Promise.all([paint(10, 255), paint(20, 128)])

    expect(store().snapshot?.customLed[10]).toEqual({ r: 255, g: 0, b: 0 })
    expect(store().snapshot?.customLed[20]).toEqual({ r: 128, g: 0, b: 0 })
  })
})

describe('deviceStore notifications', () => {
  it('tracks 2.4G sleep and wake', async () => {
    await store().connectDemo('2.4g')
    const emulator = store().demoEmulator!

    emulator.notify('sleep')
    expect(store().isSleeping).toBe(true)
    emulator.notify('wake')
    expect(store().isSleeping).toBe(false)
  })

  it('keeps the session when the keyboard leaves the dongle and reloads when it wakes', async () => {
    await store().connectDemo('2.4g')
    const emulator = store().demoEmulator!

    // 실기기: 절전에 들어가면 동글이 '키보드 연결 끊김'을 보낸다 (확인 8)
    emulator.notify('disconnect')
    expect(store().status).toBe('ready')
    expect(store().isLinkLost).toBe(true)

    emulator.memory.gameMode[4] = 5
    emulator.notify('wake')
    await vi.waitFor(() => expect(store().isLinkLost).toBe(false))
    expect(store().snapshot!.gameMode.keyDelay).toBe(5)
  })

  it('reloads on demand while the keyboard is away', async () => {
    await store().connectDemo('2.4g')
    store().demoEmulator!.notify('disconnect')

    await store().reload()

    expect(store().isLinkLost).toBe(false)
  })
})

describe('deviceStore races', () => {
  it('drops the session and closes the device when the receiver is unplugged', async () => {
    const { hid, emulator } = createEmulatedHid('2.4g')
    await store().connect(hid, 'request')
    const control = store().keyboard!.control

    emulator.onReenumerate!(emulator.devices, [])
    await Promise.resolve()

    expect(store().status).toBe('disconnected')
    expect(store().lastError).toBe('errors.keyboardDisconnected')
    expect(control.opened).toBe(false)
  })

  it('does not bring back a snapshot when a reload finishes after disconnect', async () => {
    await store().connectDemo('usb')

    const reloading = store().reload()
    await store().disconnect()
    await reloading.catch(() => undefined)

    expect(store().snapshot).toBeNull()
    expect(store().status).toBe('disconnected')
  })

  it('swallows a failing reload after a reset notification', async () => {
    await store().connectDemo('2.4g')
    const client = store().keyboard!.client
    client.initialize = async () => {
      throw new Error('gone')
    }

    store().demoEmulator!.notify('reset')
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(store().lastError).toBe('errors.initFailed')
  })
})

describe('deviceStore auto reconnect', () => {
  it('reconnects to a permitted keyboard only once per page load', async () => {
    const { hid } = createEmulatedHid('usb')

    await store().autoReconnect(hid)
    expect(store().status).toBe('ready')

    await store().disconnect()
    await store().autoReconnect(hid)
    expect(store().status).toBe('disconnected')
  })
})

describe('deviceStore report rate re-enumeration', () => {
  it('reconnects when the keyboard re-enumerates after a report rate change', async () => {
    await store().connectDemo('usb')
    const before = store().keyboard
    const mode = store().snapshot!.gameMode

    await store().saveGameMode({ ...mode, reportRateCode: 3 })

    expect(store().status).toBe('ready')
    expect(store().keyboard).not.toBe(before)
    expect(store().keyboard!.control.opened).toBe(true)
    expect(store().snapshot!.gameMode.reportRateCode).toBe(3)
    expect(await store().keyboard!.client.readGameMode()).toMatchObject({ reportRateCode: 3 })
  })

  it('does not re-enumerate when the report rate is unchanged', async () => {
    await store().connectDemo('usb')
    const before = store().keyboard
    const mode = store().snapshot!.gameMode

    await store().saveGameMode({ ...mode, keyDelay: 5 })

    expect(store().keyboard).toBe(before)
    expect(store().snapshot!.gameMode.keyDelay).toBe(5)
  })
})
