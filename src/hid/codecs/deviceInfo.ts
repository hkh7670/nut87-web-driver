import { u16le } from './bytes.ts'

export const DEVICE_INFO_SIZE = 48
const DEFAULT_MACRO_SPACE = 512
const NO_EXTERNAL_VERSION = 0xffff

export interface DeviceInfo {
  macroSpaceSize: number
  vendorId: number
  productId: number
  version: string
  workMode: number
  batteryLevel: number
  chargeStatus: number
  /** 키보드는 1부터 센다 */
  currentProfile: number
  gifMaxFrames: number
  /** 1이면 타임아웃 2000ms, FUNC_V2 키 인코딩을 쓴다 */
  frameVersion: number
  lightingVersion: number
  isFirmwareCorrupted: boolean
  maxProfile: number
  externalVersion: string | null
}

/** 0x0102 → "1.02": 상위 두 니블(앞자리 0 제거) . 하위 두 니블 */
export function formatVersion(raw: number): string {
  const nibbles = [(raw >> 12) & 0xf, (raw >> 8) & 0xf, (raw >> 4) & 0xf, raw & 0xf]
  const major = nibbles.slice(0, 2).join('').replace(/^0+(?=\d)/, '')
  return `${major}.${nibbles.slice(2).join('')}`
}

export function decodeDeviceInfo(bytes: Uint8Array): DeviceInfo {
  const external = u16le(bytes, 36)
  return {
    macroSpaceSize: bytes[1] === 1 ? u16le(bytes, 2) : DEFAULT_MACRO_SPACE,
    vendorId: u16le(bytes, 4),
    productId: u16le(bytes, 6),
    version: formatVersion(u16le(bytes, 8)),
    workMode: bytes[16],
    batteryLevel: bytes[17],
    chargeStatus: bytes[18],
    currentProfile: bytes[19],
    gifMaxFrames: u16le(bytes, 24),
    frameVersion: bytes[30],
    lightingVersion: bytes[31],
    isFirmwareCorrupted: bytes[32] === 1,
    maxProfile: bytes[33],
    externalVersion: external === NO_EXTERNAL_VERSION ? null : formatVersion(external),
  }
}
