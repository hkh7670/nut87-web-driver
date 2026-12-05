import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Cmd } from '../../hid/commands.ts'
import { initI18n } from '../../i18n/index.ts'
import { useDeviceStore } from '../../store/deviceStore.ts'
import { usePreferencesStore } from '../../store/preferencesStore.ts'
import { SettingsPage } from './SettingsPage.tsx'

beforeAll(() => {
  initI18n('en')
})

beforeEach(() => {
  usePreferencesStore.setState({ language: 'en' })
})

function renderPage() {
  return render(
    <App>
      <SettingsPage />
    </App>,
  )
}

/** antd 버튼형 라디오는 input이 숨겨져 있어 감싼 label을 누른다 */
const radioLabel = (name: string) => screen.getByRole('radio', { name }).closest('label')!

const readGameMode = () => useDeviceStore.getState().keyboard!.client.readGameMode()

describe('SettingsPage', () => {
  it('saves report rate and key delay to the keyboard, without sleep on USB', async () => {
    await act(() => useDeviceStore.getState().connectDemo('usb'))
    const user = userEvent.setup()
    renderPage()

    expect(screen.queryByRole('switch', { name: 'Sleep mode' })).not.toBeInTheDocument()
    await user.click(radioLabel('1000Hz'))
    await waitFor(async () => expect((await readGameMode()).reportRateCode).toBe(3))
    await waitFor(() => expect(screen.getByRole('radio', { name: '5' })).toBeEnabled())
    await user.click(radioLabel('5'))
    await waitFor(async () => expect((await readGameMode()).keyDelay).toBe(5))
  })

  it('turns 2.4G sleep off and on', async () => {
    await act(() => useDeviceStore.getState().connectDemo('2.4g'))
    const user = userEvent.setup()
    renderPage()

    const sleep = screen.getByRole('switch', { name: 'Sleep mode' })
    expect(sleep).toBeChecked()
    await user.click(sleep)
    await waitFor(async () => expect((await readGameMode()).sleepMinutes).toBe(0))
    await user.click(sleep)
    await waitFor(async () => expect((await readGameMode()).sleepMinutes).toBe(1))
  })

  it('factory resets only after confirmation', async () => {
    await act(() => useDeviceStore.getState().connectDemo('usb'))
    const emulator = useDeviceStore.getState().demoEmulator!
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Reset everything' }))
    const dialog = await screen.findByRole('dialog')
    expect(emulator.sentPackets.some((p) => p[1] === Cmd.SET_FACTORY_RESET)).toBe(false)
    await user.click(within(dialog).getByRole('button', { name: 'Reset' }))
    await waitFor(() =>
      expect(emulator.sentPackets.filter((p) => p[1] === Cmd.SET_FACTORY_RESET)).toHaveLength(1),
    )
  })
})
