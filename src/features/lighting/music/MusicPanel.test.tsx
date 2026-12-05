import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '../../../i18n/index.ts'
import { useDeviceStore } from '../../../store/deviceStore.ts'
import { usePreferencesStore } from '../../../store/preferencesStore.ts'
import { MusicPanel } from './MusicPanel.tsx'

// jsdom에는 화면 공유와 Web Audio가 없으므로 음량 측정기만 가짜로 바꾼다
vi.mock('./audioLevel.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./audioLevel.ts')>()
  class FakeMeter {
    async start() {}
    loudness() {
      return 800
    }
    stop() {}
  }
  return { ...actual, SystemAudioMeter: FakeMeter }
})

beforeAll(() => {
  initI18n('en')
  Object.defineProperty(navigator, 'mediaDevices', { value: { getDisplayMedia: vi.fn() }, configurable: true })
})

beforeEach(async () => {
  usePreferencesStore.setState({ language: 'en' })
  await act(() => useDeviceStore.getState().connectDemo('usb'))
})

describe('MusicPanel', () => {
  it('streams music frames to the keyboard while connected and stops on disconnect', async () => {
    const user = userEvent.setup()
    render(
      <App>
        <MusicPanel />
      </App>,
    )
    const emulator = useDeviceStore.getState().demoEmulator!

    await user.click(screen.getByRole('button', { name: 'Connect sound' }))
    await waitFor(() => expect(emulator.musicFrames.length).toBeGreaterThan(0))

    await user.click(await screen.findByRole('button', { name: 'Disconnect' }))
    const sent = emulator.musicFrames.length
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(emulator.musicFrames.length - sent).toBeLessThanOrEqual(2)
  })
})
