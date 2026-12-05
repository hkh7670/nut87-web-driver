import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { NUT87_KEYS } from '../../config/nut87.ts'
import { initI18n } from '../../i18n/index.ts'
import { useDeviceStore } from '../../store/deviceStore.ts'
import { usePreferencesStore } from '../../store/preferencesStore.ts'
import { CustomKeysPage } from './CustomKeysPage.tsx'

const keyA = NUT87_KEYS.find((k) => k.label === 'A')!
const slotBytes = (memory: Uint8Array, value: number) => [...memory.subarray(value * 4, value * 4 + 4)]

const keyboard = () => within(screen.getByRole('group', { name: 'Keyboard' }))
const picker = () => within(screen.getByRole('tabpanel'))

function renderPage() {
  return render(
    <App>
      <CustomKeysPage />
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

describe('CustomKeysPage', () => {
  it('writes the picked key to the selected slot on the keyboard', async () => {
    const user = userEvent.setup()
    renderPage()
    const memory = useDeviceStore.getState().demoEmulator!.memory

    await user.click(keyboard().getByRole('button', { name: 'A' }))
    await user.click(picker().getByRole('button', { name: 'B' }))

    await waitFor(() => expect(slotBytes(memory.keymap, keyA.value)).toEqual([2, 0, 5, 0]))
    expect(keyboard().getByRole('button', { name: 'A' })).toHaveTextContent('B')
  })

  it('warns instead of writing when no key is selected', async () => {
    const user = userEvent.setup()
    renderPage()
    const before = useDeviceStore.getState().demoEmulator!.sentPackets.length

    await user.click(picker().getByRole('button', { name: 'B' }))

    expect(await screen.findByText('Please select a key!')).toBeInTheDocument()
    expect(useDeviceStore.getState().demoEmulator!.sentPackets.length).toBe(before)
  })

  it('locks F1-F12 on the Fn layer and writes to the Fn keymap', async () => {
    const user = userEvent.setup()
    renderPage()
    const memory = useDeviceStore.getState().demoEmulator!.memory

    await user.click(screen.getByText('Fn layer'))
    expect(keyboard().getByRole('button', { name: 'F1' })).toBeDisabled()
    await user.click(keyboard().getByRole('button', { name: 'A' }))
    await user.click(picker().getByRole('button', { name: 'B' }))

    await waitFor(() => expect(slotBytes(memory.fnKeymap, keyA.value)).toEqual([2, 0, 5, 0]))
    expect(slotBytes(memory.keymap, keyA.value)).toEqual([0, 0, 0, 0])
  })
})
