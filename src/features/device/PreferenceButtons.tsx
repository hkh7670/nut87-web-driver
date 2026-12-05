import { MoonOutlined, SunOutlined } from '@ant-design/icons'
import { Button, Select } from 'antd'
import { LANGUAGES, type Language } from '../../i18n/index.ts'
import { usePreferencesStore } from '../../store/preferencesStore.ts'

const LANGUAGE_LABELS: Record<Language, string> = { ko: '한국어', en: 'English' }

export function PreferenceButtons() {
  const theme = usePreferencesStore((s) => s.theme)
  const setTheme = usePreferencesStore((s) => s.setTheme)
  const language = usePreferencesStore((s) => s.language)
  const setLanguage = usePreferencesStore((s) => s.setLanguage)

  return (
    <>
      <Select
        aria-label="language"
        value={language}
        onChange={setLanguage}
        options={LANGUAGES.map((value) => ({ value, label: LANGUAGE_LABELS[value] }))}
        style={{ width: 110 }}
      />
      <Button
        aria-label="theme"
        icon={theme === 'dark' ? <SunOutlined /> : <MoonOutlined />}
        onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      />
    </>
  )
}
