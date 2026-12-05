import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { useDeviceStore } from '../../store/deviceStore.ts'
import { useReloadOnKeyPress } from './useReloadOnKeyPress.ts'

const store = () => useDeviceStore.getState()

afterEach(async () => {
  await store().disconnect()
})

describe('useReloadOnKeyPress', () => {
  it('reloads the keyboard after a key press while it is away from the receiver', async () => {
    await act(() => store().connectDemo('2.4g'))
    renderHook(() => useReloadOnKeyPress(0))
    act(() => store().demoEmulator!.notify('disconnect'))
    expect(store().isLinkLost).toBe(true)

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    })

    await waitFor(() => expect(store().isLinkLost).toBe(false))
  })

  it('does nothing on key presses while the keyboard is linked', async () => {
    await act(() => store().connectDemo('2.4g'))
    renderHook(() => useReloadOnKeyPress(0))
    const sent = store().demoEmulator!.sentPackets.length

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    })
    await new Promise((resolve) => setTimeout(resolve, 10))

    expect(store().demoEmulator!.sentPackets).toHaveLength(sent)
  })
})
