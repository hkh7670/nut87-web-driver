import { rgbToHex } from './lightingLogic.ts'
import { KEY_ROW_LENGTHS, gridToKeyColors } from './gifLighting.ts'

/** 공식과 같은 가져오기 제한 */
export const MAX_GIF_DIMENSION = 2000
/** 지나치게 긴 GIF로 브라우저가 멈추지 않게 읽을 프레임 상한 */
const MAX_DECODED_FRAMES = 1000

export class GifTooLargeError extends Error {}

/**
 * .gif 파일을 키 배열 크기(가장 긴 행 x 행 수)로 줄여 프레임마다 키 색을 뽑는다.
 * 브라우저 내장 ImageDecoder(WebCodecs)를 쓰므로 추가 라이브러리가 필요 없다.
 */
export async function decodeGifFile(file: Blob): Promise<string[]> {
  const decoder = new ImageDecoder({ data: file.stream(), type: 'image/gif' })
  try {
    await decoder.tracks.ready
    const frameCount = Math.min(decoder.tracks.selectedTrack?.frameCount ?? 0, MAX_DECODED_FRAMES)
    const columns = Math.max(...KEY_ROW_LENGTHS)
    const rows = KEY_ROW_LENGTHS.length
    const canvas = new OffscreenCanvas(columns, rows)
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('Canvas 2D is not available')

    const keyColors: string[] = []
    for (let index = 0; index < frameCount; index++) {
      const { image } = await decoder.decode({ frameIndex: index })
      try {
        if (image.displayWidth > MAX_GIF_DIMENSION || image.displayHeight > MAX_GIF_DIMENSION) {
          throw new GifTooLargeError()
        }
        context.clearRect(0, 0, columns, rows)
        context.drawImage(image, 0, 0, columns, rows)
      } finally {
        image.close()
      }
      keyColors.push(...gridToKeyColors(readGrid(context, columns, rows), columns, KEY_ROW_LENGTHS))
    }
    return keyColors
  } finally {
    decoder.close()
  }
}

function readGrid(context: OffscreenCanvasRenderingContext2D, columns: number, rows: number): string[] {
  const { data } = context.getImageData(0, 0, columns, rows)
  return Array.from({ length: columns * rows }, (_, cell) =>
    rgbToHex({ r: data[cell * 4], g: data[cell * 4 + 1], b: data[cell * 4 + 2] }),
  )
}
