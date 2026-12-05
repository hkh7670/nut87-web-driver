import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface MacroNamesState {
  /** 매크로 ID → 이름. 키보드에는 이름을 저장할 곳이 없어 공식처럼 브라우저에 보관한다. */
  names: Record<number, string>
  setNames: (names: Record<number, string>) => void
}

export const useMacroNamesStore = create<MacroNamesState>()(
  persist(
    (set) => ({
      names: {},
      setNames: (names) => set({ names }),
    }),
    { name: 'nut87-macro-names' },
  ),
)
