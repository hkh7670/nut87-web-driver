import { App as AntApp, ConfigProvider, theme as antTheme } from 'antd'
import enUS from 'antd/locale/en_US'
import koKR from 'antd/locale/ko_KR'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { RouterProvider } from 'react-router/dom'
import { usePreferencesStore } from '../store/preferencesStore.ts'
import { router } from './router.tsx'

/** 공식 드라이버와 같은 주황색 */
const PRIMARY_COLOR = '#ff6000'

export function App() {
  const themeMode = usePreferencesStore((s) => s.theme)
  const language = usePreferencesStore((s) => s.language)
  const { i18n } = useTranslation()

  useEffect(() => {
    void i18n.changeLanguage(language)
    document.documentElement.lang = language
  }, [i18n, language])

  return (
    <ConfigProvider
      locale={language === 'ko' ? koKR : enUS}
      theme={{
        algorithm: themeMode === 'dark' ? antTheme.darkAlgorithm : antTheme.defaultAlgorithm,
        token: { colorPrimary: PRIMARY_COLOR },
        cssVar: { prefix: 'ant' },
      }}
    >
      <AntApp>
        <RouterProvider router={router} />
      </AntApp>
    </ConfigProvider>
  )
}
