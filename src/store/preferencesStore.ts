import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { detectLanguage, type Language } from '../i18n/index.ts'

export type ThemeMode = 'light' | 'dark'

interface PreferencesState {
  theme: ThemeMode
  language: Language
  /** 백업 안내를 이미 본 장치 (productName) */
  backupReminderSeen: string[]
  setTheme: (theme: ThemeMode) => void
  setLanguage: (language: Language) => void
  markBackupReminderSeen: (productName: string) => void
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      theme: window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
      language: detectLanguage(),
      backupReminderSeen: [],
      setTheme: (theme) => set({ theme }),
      setLanguage: (language) => set({ language }),
      markBackupReminderSeen: (productName) =>
        set((state) => ({ backupReminderSeen: [...new Set([...state.backupReminderSeen, productName])] })),
    }),
    { name: 'nut87-preferences' },
  ),
)
