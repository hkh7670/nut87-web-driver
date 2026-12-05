import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { en } from './en.ts'
import { ko } from './ko.ts'

export type Language = 'ko' | 'en'
export const LANGUAGES: readonly Language[] = ['ko', 'en']

export function initI18n(language: Language): typeof i18n {
  void i18n.use(initReactI18next).init({
    resources: { ko: { translation: ko }, en: { translation: en } },
    lng: language,
    fallbackLng: 'ko',
    interpolation: { escapeValue: false },
  })
  return i18n
}

export function detectLanguage(): Language {
  return navigator.language.toLowerCase().startsWith('ko') ? 'ko' : 'en'
}
