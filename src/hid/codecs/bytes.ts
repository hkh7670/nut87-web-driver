export const u16le = (bytes: ArrayLike<number>, offset: number): number =>
  bytes[offset] | (bytes[offset + 1] << 8)

export const u32le = (bytes: ArrayLike<number>, offset: number): number =>
  (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0

const MAX_BYTE = 0xff
const MAX_U16 = 0xffff

/** 장치에 쓸 값이 한 바이트에 들어가는지 확인한다. 잘린 값이 조용히 기록되는 것을 막는다. */
export function byteValues(values: readonly number[]): number[] {
  values.forEach((value) => {
    if (!Number.isInteger(value) || value < 0 || value > MAX_BYTE) {
      throw new RangeError(`Value must be an integer 0-${MAX_BYTE}, got ${value}`)
    }
  })
  return [...values]
}

export function assertU16(value: number): number {
  if (!Number.isInteger(value) || value < 0 || value > MAX_U16) {
    throw new RangeError(`Value must be an integer 0-${MAX_U16}, got ${value}`)
  }
  return value
}

export function assertLength(actual: number, expected: number, what: string): void {
  if (actual !== expected) throw new RangeError(`${what} must have ${expected} entries, got ${actual}`)
}
