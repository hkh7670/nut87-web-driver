import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { GifEffect } from '../features/lighting/gifLighting.ts'

interface GifLibraryState {
  /** 사용자가 가져온 GIF 조명 (브라우저에만 저장) */
  customGifs: GifEffect[]
  addGif: (gif: GifEffect) => void
  removeGif: (gifId: string) => void
}

export const useGifLibraryStore = create<GifLibraryState>()(
  persist(
    (set) => ({
      customGifs: [],
      addGif: (gif) => set((state) => ({ customGifs: [...state.customGifs, gif] })),
      removeGif: (gifId) => set((state) => ({ customGifs: state.customGifs.filter((gif) => gif.gifId !== gifId) })),
    }),
    { name: 'nut87-gif-library' },
  ),
)
