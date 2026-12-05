import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { NUT87_KEYS } from '../../config/nut87.ts'
import { initI18n } from '../../i18n/index.ts'
import { useDeviceStore } from '../../store/deviceStore.ts'
import { usePreferencesStore } from '../../store/preferencesStore.ts'
import { AdvancedKeysPage } from './AdvancedKeysPage.tsx'

const key = (label: string) => NUT87_KEYS.find((k) => k.label === label)!
const A = key('A')
const D = key('D')

beforeAll(() => {
  initI18n('en')
})

beforeEach(async () => {
  usePreferencesStore.setState({ language: 'en' })
  await act(() => useDeviceStore.getState().connectDemo('usb'))
})

function renderPage() {
  return render(
    <App>
      <AdvancedKeysPage />
    </App>,
  )
}

const readKeymap = () => useDeviceStore.getState().keyboard!.client.readKeymap('base')

async function openKey(user: ReturnType<typeof userEvent.setup>, label: string) {
  const keyboard = screen.getByRole('group', { name: 'Advanced key binding' })
  await user.click(within(keyboard).getByRole('button', { name: label }))
  return screen.findByRole('dialog')
}

async function pick(
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  field: string,
  option: string,
) {
  await user.click(within(dialog).getByRole('combobox', { name: field }))
  await user.keyboard(option)
  const options = await screen.findAllByTitle(option)
  await user.click(options[options.length - 1])
}

describe('AdvancedKeysPage', () => {
  it('binds a SOCD pair to both keys and removes both together', async () => {
    const user = userEvent.setup()
    renderPage()

    const dialog = await openKey(user, 'A')
    await pick(user, dialog, 'Paired key (key 2)', 'D')
    await user.click(within(dialog).getByRole('radio', { name: /Key 1 wins/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Save to keyboard' }))

    const expected = { page: 'SOCD', mode: 1, codeA: A.hid, codeB: D.hid }
    await waitFor(async () => expect((await readKeymap())[D.value]).toEqual(expected))
    expect((await readKeymap())[A.value]).toEqual(expected)
    expect(screen.getByText('1/40 used')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'D · SOCD' }))
    const again = await screen.findByRole('dialog')
    await user.click(within(again).getByRole('button', { name: 'Remove advanced key' }))
    await waitFor(async () => expect((await readKeymap())[A.value]).toBeNull())
    expect((await readKeymap())[D.value]).toBeNull()
  })

  it('binds a hold/tap key with the hold time in 10 ms units', async () => {
    const user = userEvent.setup()
    renderPage()

    const dialog = await openKey(user, 'A')
    await user.click(within(dialog).getByText('Hold/Tap (MT)'))
    await pick(user, dialog, 'On tap', 'Esc')
    await user.click(within(dialog).getByRole('button', { name: 'Save to keyboard' }))

    await waitFor(async () =>
      expect((await readKeymap())[A.value]).toEqual({
        page: 'MT',
        holdCode: A.hid,
        tapCode: 41,
        timeTens: 40,
      }),
    )
  })
})
