import { NUT87_KEYS, NUT87_LAYOUT_SIZE } from '../../../config/nut87.ts'
import type { Rgb } from '../../../hid/codecs/lighting.ts'
import type { MusicFrameEntry } from '../../../hid/nut87Client.ts'

/** 캔버스의 한 영역 픽셀(RGBA)을 읽는다 */
export type PixelReader = (x: number, y: number, width: number, height: number) => ArrayLike<number>

/** 영역 평균 색 (공식 Ode) */
export function averageColor(pixels: ArrayLike<number>): Rgb {
  const count = pixels.length / 4
  if (!count) return { r: 0, g: 0, b: 0 }
  let r = 0
  let g = 0
  let b = 0
  for (let i = 0; i < pixels.length; i += 4) {
    r += pixels[i]
    g += pixels[i + 1]
    b += pixels[i + 2]
  }
  return { r: Math.round(r / count), g: Math.round(g / count), b: Math.round(b / count) }
}

/**
 * 키보드 배열을 캔버스 전체에 펼쳐 놓았을 때 각 키가 덮는 영역의 평균 색을 뽑는다.
 * 공식은 화면에서 캔버스 위에 겹친 키 위치를 재지만, 배열 좌표를 비율로 옮겨도 결과는 같다.
 */
export function sampleKeyColors(read: PixelReader, canvasWidth: number, canvasHeight: number): MusicFrameEntry[] {
  const scaleX = canvasWidth / NUT87_LAYOUT_SIZE.width
  const scaleY = canvasHeight / NUT87_LAYOUT_SIZE.height
  return NUT87_KEYS.map((key) => {
    const left = Math.floor(key.x * scaleX)
    const top = Math.floor(key.y * scaleY)
    const width = Math.max(1, Math.min(canvasWidth - left, Math.ceil(key.w * scaleX)))
    const height = Math.max(1, Math.min(canvasHeight - top, Math.ceil(scaleY)))
    return { slot: key.value, color: averageColor(read(left, top, width, height)) }
  })
}
