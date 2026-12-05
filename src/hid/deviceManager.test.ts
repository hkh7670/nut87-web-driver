import { describe, expect, it, vi } from 'vitest'
import { createEmulatedHid } from './emulator/emulatedHid.ts'
import { createMockHidDevice } from '../test/mockHidDevice.ts'
import { connectKeyboard, listenKeyboardNotifications, NUT87_FILTERS } from './deviceManager.ts'

describe('connectKeyboard', () => {
  it('picks the control interface among all NUT87 interfaces over USB (as measured on hardware)', async () => {
    const { hid } = createEmulatedHid('usb')

    const keyboard = await connectKeyboard(hid, 'request')

    expect(keyboard?.model.connection).toBe('usb')
    expect(keyboard?.control.opened).toBe(true)
    expect(keyboard?.diagnostics).toMatchObject({
      productName: 'NUT87',
      usagePages: [0x0001, 0x000c, 0xff70, 0xff68],
      controlUsagePage: 0xff68,
      packetSize: 64,
      hasBulkInterface: false,
    })
  })

  it('works over 2.4G without a bulk interface', async () => {
    const { hid } = createEmulatedHid('2.4g')

    const keyboard = await connectKeyboard(hid, 'request')

    expect(keyboard?.model.productName).toBe('NUT87 2.4G')
    expect(keyboard?.diagnostics.controlUsagePage).toBe(0xff60)
    expect(keyboard?.diagnostics.hasBulkInterface).toBe(false)
  })

  it('asks the browser only for NUT87 product ids', async () => {
    const { hid } = createEmulatedHid('usb')
    const spy = vi.spyOn(hid, 'requestDevice')

    await connectKeyboard(hid, 'request')

    expect(spy).toHaveBeenCalledWith({ filters: NUT87_FILTERS })
  })

  it('returns null when the user cancels the chooser', async () => {
    const { hid } = createEmulatedHid('usb')
    vi.spyOn(hid, 'requestDevice').mockResolvedValue([])

    await expect(connectKeyboard(hid, 'request')).resolves.toBeNull()
  })

  it('ignores devices with another product name sharing the id', async () => {
    const other = createMockHidDevice({})
    Object.assign(other.device, { productName: 'NUT75', open: async () => undefined })
    const { hid } = createEmulatedHid('usb')
    vi.spyOn(hid, 'getDevices').mockResolvedValue([other.device])

    await expect(connectKeyboard(hid, 'reconnect')).resolves.toBeNull()
  })
})

describe('listenKeyboardNotifications', () => {
  it('reports sleep, wake and disconnect packets and stops after unsubscribe', async () => {
    const { hid, emulator } = createEmulatedHid('2.4g')
    const keyboard = await connectKeyboard(hid, 'request')
    const events: string[] = []

    const stop = listenKeyboardNotifications(keyboard!.control, (kind) => events.push(kind))
    emulator.notify('sleep')
    emulator.notify('wake')
    emulator.notify('disconnect')
    stop()
    emulator.notify('reset')

    expect(events).toEqual(['sleep', 'wake', 'disconnect'])
  })
})
