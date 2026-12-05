import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { MusicSettings } from '../features/lighting/music/musicVisualizer.ts'

interface MusicSettingsState extends MusicSettings {
  update: (patch: Partial<MusicSettings>) => void
}

/** 음악 연동 설정. 공식처럼 브라우저에 저장한다 (기본값도 공식과 같다). */
export const useMusicSettingsStore = create<MusicSettingsState>()(
  persist(
    (set) => ({
      mode: 13,
      amplitude: 50,
      background: 0,
      backgroundBrightness: 100,
      update: (patch) => set(patch),
    }),
    { name: 'nut87-music-settings' },
  ),
)
