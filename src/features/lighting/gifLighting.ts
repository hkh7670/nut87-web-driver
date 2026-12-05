import { z } from 'zod'
import glacier from '../../config/data/gif/glacier_87.json'
import heart from '../../config/data/gif/heart_87.json'
import jade from '../../config/data/gif/jade_87.json'
import orange from '../../config/data/gif/orange_87.json'
import plum from '../../config/data/gif/plum_87.json'
import spring from '../../config/data/gif/spring_87.json'
import white from '../../config/data/gif/white_87.json'
import { NUT87_KEYS } from '../../config/nut87.ts'
import type { Rgb } from '../../hid/codecs/lighting.ts'
import type { GifUpload } from '../../hid/nut87Client.ts'

const KEY_COUNT = NUT87_KEYS.length
/** 공식: 프레임 간격 = ceil(106 - 속도) */
const DELAY_BASE = 106
const HEX_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

const gifEffectSchema = z.object({
  name: z.string().max(100),
  /** 기본 효과의 이름 번역 키 (gif_key_text*) */
  text: z.string().optional(),
  speed: z.number().int().min(1).max(105),
  data: z
    .array(z.string().regex(HEX_COLOR))
    .min(KEY_COUNT)
    .refine((data) => data.length % KEY_COUNT === 0, 'data must be whole frames'),
})

/** GIF 조명 효과. data는 프레임마다 키 순서(NUT87_KEYS)대로 이어 붙인 색상이다 (공식 JSON 형식). */
export interface GifEffect {
  gifId: string
  name: string
  text?: string
  speed: number
  data: string[]
}

const builtIn = (json: unknown): GifEffect => {
  const gif = json as { gifId: string }
  return { ...gifEffectSchema.parse(json), gifId: gif.gifId }
}

export const BUILT_IN_GIFS: readonly GifEffect[] = [heart, glacier, spring, jade, white, plum, orange].map(builtIn)

export function parseHexColor(hex: string): Rgb {
  const match = HEX_COLOR.exec(hex)
  if (!match) throw new Error(`Invalid color: ${hex}`)
  const digits = match[1].length === 3 ? [...match[1]].map((d) => d + d).join('') : match[1]
  return {
    r: parseInt(digits.slice(0, 2), 16),
    g: parseInt(digits.slice(2, 4), 16),
    b: parseInt(digits.slice(4, 6), 16),
  }
}

export function gifFrameCount(gif: GifEffect): number {
  return gif.data.length / KEY_COUNT
}

/** 키보드에 올릴 형태로 바꾼다. 키보드가 담을 수 있는 프레임 수를 넘으면 앞부분만 쓴다 (공식과 같다). */
export function buildGifUpload(gif: GifEffect, maxFrames: number): { upload: GifUpload; isTruncated: boolean } {
  const total = gifFrameCount(gif)
  const frames = Math.min(total, maxFrames)
  return {
    upload: {
      frames,
      delay: Math.ceil(DELAY_BASE - gif.speed),
      colors: gif.data.slice(0, frames * KEY_COUNT).map(parseHexColor),
    },
    isTruncated: total > maxFrames,
  }
}

/** 공식 드라이버에서 내보낸 GIF 조명 JSON을 읽는다 */
export function parseGifEffect(text: string, gifId: string): GifEffect {
  const parsed = gifEffectSchema.parse(JSON.parse(text))
  return { gifId, name: parsed.name, speed: parsed.speed, data: parsed.data }
}

/** 키 배열의 행마다 키 수 (위에서부터) */
export const KEY_ROW_LENGTHS: readonly number[] = [...new Set(NUT87_KEYS.map((key) => key.y))].map(
  (y) => NUT87_KEYS.filter((key) => key.y === y).length,
)

/** 열 수 x 행 수 격자 색에서 행마다 앞쪽 키 수만큼 뽑아 키 순서 색으로 만든다 (공식 GIF 가져오기 방식) */
export function gridToKeyColors(grid: readonly string[], columns: number, rowLengths: readonly number[]): string[] {
  return rowLengths.flatMap((length, row) =>
    Array.from({ length }, (_, col) => grid[row * columns + col] ?? '#000000'),
  )
}
