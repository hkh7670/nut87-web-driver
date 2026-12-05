import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { NUT87_KEYS } from '../../config/nut87.ts'
import { initI18n } from '../../i18n/index.ts'
import { useDeviceStore } from '../../store/deviceStore.ts'
import { useMacroNamesStore } from '../../store/macroNamesStore.ts'
import { usePreferencesStore } from '../../store/preferencesStore.ts'
import { MacroPage } from './MacroPage.tsx'

const keyQ = NUT87_KEYS.find((k) => k.label === 'Q')!

function renderPage() {
  return render(
    <App>
      <MacroPage />
    </App>,
  )
}

const press = (code: string, type: 'keyDown' | 'keyUp') => fireEvent[type](document, { code, key: code })

beforeAll(() => {
  initI18n('en')
})

beforeEach(async () => {
  usePreferencesStore.setState({ language: 'en' })
  useMacroNamesStore.setState({ names: {} })
  await act(() => useDeviceStore.getState().connectDemo('usb'))
})

describe('MacroPage', () => {
  it('records key presses into a new macro and saves it to the keyboard', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'New' }))
    await user.click(screen.getByRole('button', { name: 'Start recording' }))
    press('KeyA', 'keyDown')
    press('KeyA', 'keyDown') // 누르고 있는 동안 반복 입력은 무시
    press('KeyA', 'keyUp')
    await user.click(screen.getByRole('button', { name: 'Stop recording' }))
    await user.click(screen.getByRole('button', { name: 'Save to keyboard' }))

    await waitFor(() => expect(useDeviceStore.getState().snapshot?.macros).toHaveLength(1))
    const saved = await useDeviceStore.getState().keyboard!.client.readMacros()
    expect(saved[0]).toMatchObject({
      macroId: 0,
      actions: [
        { kind: 'key', code: 4, isPress: true },
        { kind: 'key', code: 4, isPress: false, delay: 0 },
      ],
    })
    expect(useMacroNamesStore.getState().names).toEqual({ 0: 'M1' })
  })

  it('assigns a saved macro to a key with repeat playback', async () => {
    await act(() =>
      useDeviceStore.getState().saveMacros([{ macroId: 4, actions: [{ kind: 'key', code: 4, isPress: true, delay: 0 }] }]),
    )
    useMacroNamesStore.setState({ names: { 4: 'Hello' } })
    const user = userEvent.setup()
    renderPage()

    const keyboard = within(screen.getByRole('group', { name: 'Assign macros to keys' }))
    await user.click(keyboard.getByRole('button', { name: 'Q' }))
    const dialog = within(await screen.findByRole('dialog'))
    await user.click(dialog.getByText('Repeat a set number of times'))
    const count = dialog.getByRole('spinbutton', { name: 'Repeat count' })
    await user.clear(count)
    await user.type(count, '3')
    await user.click(dialog.getByRole('button', { name: 'Assign' }))

    await waitFor(() =>
      expect(useDeviceStore.getState().snapshot?.keymap[keyQ.value]).toEqual({ page: 'MACRO', macroId: 4, mode: 1, repeat: 3 }),
    )
    expect(keyboard.getByRole('button', { name: 'Q' }).textContent).toContain('Hello')
  })

  it('does not delete a macro that a key uses', async () => {
    await act(async () => {
      const store = useDeviceStore.getState()
      await store.saveMacros([{ macroId: 0, actions: [{ kind: 'key', code: 4, isPress: true, delay: 0 }] }])
      const keymap = store.snapshot!.keymap.map((slot, i) =>
        i === keyQ.value ? ({ page: 'MACRO', macroId: 0, mode: 0, repeat: 0 } as const) : slot,
      )
      await useDeviceStore.getState().saveKeymap('base', keymap)
    })
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(await screen.findByRole('button', { name: 'OK' }))

    expect(await screen.findByText('This macro is assigned to a key. Unassign it first.')).toBeTruthy()
    expect(within(screen.getByRole('list', { name: 'Macros' })).getAllByRole('listitem')).toHaveLength(1)
  })
})
