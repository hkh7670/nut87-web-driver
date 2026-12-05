import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { NUT87_KEYS } from '../../config/nut87.ts'
import { initI18n } from '../../i18n/index.ts'
import { useDeviceStore } from '../../store/deviceStore.ts'
import { usePreferencesStore } from '../../store/preferencesStore.ts'
import { LightingPage } from './LightingPage.tsx'

const keyA = NUT87_KEYS.find((k) => k.label === 'A')!

function renderPage() {
  return render(
    <App>
      <LightingPage />
    </App>,
  )
}

beforeAll(() => {
  initI18n('en')
})

beforeEach(async () => {
  usePreferencesStore.setState({ language: 'en' })
  await act(() => useDeviceStore.getState().connectDemo('usb'))
})

describe('LightingPage', () => {
  it('writes the chosen effect with its default direction', async () => {
    const user = userEvent.setup()
    renderPage()
    const memory = useDeviceStore.getState().demoEmulator!.memory

    await user.click(screen.getByText('Colorful Interchange'))

    await waitFor(() => expect(memory.ledEffect[0]).toBe(10))
    expect(memory.ledEffect[11]).toBe(3)
  })

  it('turns the lighting off with mode 0', async () => {
    const user = userEvent.setup()
    renderPage()
    const memory = useDeviceStore.getState().demoEmulator!.memory

    await user.click(screen.getByRole('switch', { name: 'Lighting on' }))

    await waitFor(() => expect(memory.ledEffect[0]).toBe(0))
  })

  it('paints selected keys in per-key mode and switches the keyboard to mode 128', async () => {
    const user = userEvent.setup()
    renderPage()
    const memory = useDeviceStore.getState().demoEmulator!.memory

    await user.click(screen.getByRole('tab', { name: 'Per-key colors' }))
    await waitFor(() => expect(memory.ledEffect[0]).toBe(128))
    const keyboard = within(screen.getByRole('group', { name: 'Lighting keyboard' }))
    await user.click(keyboard.getByRole('button', { name: 'A' }))
    await user.click(screen.getByRole('button', { name: 'Apply #ff0000' }))

    await waitFor(() => expect([...memory.customLed.subarray(keyA.value * 4 + 1, keyA.value * 4 + 4)]).toEqual([255, 0, 0]))
  })

  it('switches to GIF mode and uploads the chosen built-in GIF', async () => {
    const user = userEvent.setup()
    renderPage()
    const emulator = useDeviceStore.getState().demoEmulator!

    await user.click(screen.getByRole('tab', { name: 'GIF Lighting Effect' }))
    await waitFor(() => expect(emulator.memory.ledEffect[0]).toBe(255))
    await user.click(screen.getByText('Glacier'))
    await user.click(screen.getByRole('button', { name: 'Apply to keyboard' }))

    await screen.findByText('Applied the GIF to the keyboard.')
    const first = emulator.gifChunks[0]
    // 데이터 헤더: 프레임 1개, 간격 106 - 100 = 6
    expect([...first.subarray(8, 12)]).toEqual([1, 0, 6, 0])
  })

  it('shows the colors the keyboard is currently lighting', async () => {
    const memory = useDeviceStore.getState().demoEmulator!.memory
    // 에뮬레이터는 키별 색상 모드(128)에서 키마다 저장된 색을 켠다
    memory.ledEffect[0] = 128
    memory.customLed.set([keyA.value, 255, 0, 0], keyA.value * 4)
    renderPage()

    const keyboard = within(screen.getByRole('group', { name: 'Lighting keyboard' }))
    await waitFor(() =>
      expect(keyboard.getByRole('button', { name: 'A' }).style.getPropertyValue('--key-color')).toBe('#ff0000'),
    )
  })

  it('puts the brightness slider back when saving fails', async () => {
    const client = useDeviceStore.getState().keyboard!.client
    client.writeLedEffect = async () => {
      throw new Error('boom')
    }
    renderPage()
    const slider = screen.getByRole('slider', { name: 'Brightness' })
    const before = slider.getAttribute('aria-valuenow')

    // rc-slider는 keyCode로 키를 판별한다
    fireEvent.keyDown(slider, { key: 'ArrowRight', keyCode: 39, which: 39 })
    fireEvent.keyUp(slider, { key: 'ArrowRight', keyCode: 39, which: 39 })

    await waitFor(() => expect(screen.getByRole('slider', { name: 'Brightness' }).getAttribute('aria-valuenow')).toBe(before))
    expect(await screen.findByText(/boom/)).toBeTruthy()
  })
})
