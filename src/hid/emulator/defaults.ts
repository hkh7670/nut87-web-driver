import { encodeKeymap, type KeySlot } from '../codecs/keymap.ts'

/** 실기기(2026-12 확인) 값: 펌웨어 1.20, 매크로 공간 512B, lightingVersion 1 */
export const EMULATOR_FIRMWARE_VERSION = 0x0120
export const EMULATOR_MACRO_SPACE = 512
const EMULATOR_LIGHTING_VERSION = 1

export function defaultDeviceInfo(productId: number, battery: number): Uint8Array {
  const bytes = new Uint8Array(48)
  bytes[1] = 1
  bytes[2] = EMULATOR_MACRO_SPACE & 0xff
  bytes[3] = EMULATOR_MACRO_SPACE >> 8
  bytes.set([0x45, 0x0c, productId & 0xff, productId >> 8], 4)
  bytes[8] = EMULATOR_FIRMWARE_VERSION & 0xff
  bytes[9] = EMULATOR_FIRMWARE_VERSION >> 8
  bytes[17] = battery
  bytes[19] = 1
  bytes[24] = 200
  bytes[31] = EMULATOR_LIGHTING_VERSION
  bytes[33] = 1
  bytes.set([0xff, 0xff], 36)
  return bytes
}

export function defaultGameMode(): Uint8Array {
  const bytes = new Uint8Array(56)
  bytes[3] = 10
  bytes[4] = 3
  bytes[5] = 6
  return bytes
}

export function defaultLedEffect(): Uint8Array {
  return Uint8Array.from([7, 255, 96, 0, 0xff, 0, 0, 255, 1, 5, 3, 0, 0, 0, 0xaa, 0x55])
}

/** 매뉴얼의 Fn 조합(F1~F12 미디어 키, 조명 제어)을 흉내 낸 기본 Fn 매트릭스 */
export function defaultFnMatrix(): Uint8Array {
  const slots: KeySlot[] = Array.from({ length: 128 }, () => null)
  const consumer = (usage: number): KeySlot => ({ page: 'CONSUMER', usage })
  const func = (id: number): KeySlot => ({ page: 'FUNC', id })
  slots[1] = consumer(404)
  slots[2] = consumer(547)
  slots[3] = consumer(394)
  slots[5] = consumer(387)
  slots[6] = consumer(183)
  slots[7] = consumer(182)
  slots[8] = consumer(205)
  slots[9] = consumer(181)
  slots[10] = consumer(226)
  slots[11] = consumer(234)
  slots[12] = consumer(233)
  slots[60] = func(11)
  slots[76] = func(12)
  slots[90] = func(13)
  slots[89] = func(14)
  slots[91] = func(15)
  slots[88] = func(16)
  slots[81] = func(22)
  slots[0] = func(1)
  return encodeKeymap(slots)
}
