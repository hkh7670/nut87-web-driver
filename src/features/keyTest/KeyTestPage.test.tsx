import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { initI18n } from '../../i18n/index.ts'
import { usePreferencesStore } from '../../store/preferencesStore.ts'
import { KeyTestPage } from './KeyTestPage.tsx'

beforeAll(() => {
  initI18n('en')
})

beforeEach(() => {
  usePreferencesStore.setState({ language: 'en' })
})

function renderPage() {
  return render(
    <App>
      <MemoryRouter>
        <KeyTestPage />
      </MemoryRouter>
    </App>,
  )
}

const keyboard = () => screen.getByRole('group', { name: 'Key test keyboard' })

describe('KeyTestPage', () => {
  it('highlights held keys, marks tested keys and logs hold time', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.keyboard('{a>}')
    expect(within(keyboard()).getByRole('button', { name: 'A' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await user.keyboard('{/a}')
    expect(within(keyboard()).getByRole('button', { name: 'A' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(screen.getByText('1/86 keys tested')).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'KeyA' })).toBeInTheDocument()
  })

  it('stops the browser from acting on keys like Tab, and resets', async () => {
    const user = userEvent.setup()
    renderPage()

    const event = new KeyboardEvent('keydown', { code: 'Tab', key: 'Tab', cancelable: true })
    act(() => {
      window.dispatchEvent(event)
    })
    expect(event.defaultPrevented).toBe(true)

    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect(screen.getByText('0/86 keys tested')).toBeInTheDocument()
  })
})
