import type { ConnectionType } from '../../config/nut87.ts'
import { Nut87Emulator, type EmulatorOptions } from './nut87Emulator.ts'

/** navigator.hid 가운데 이 앱이 쓰는 부분 */
export type HidProvider = Pick<
  HID,
  'requestDevice' | 'getDevices' | 'addEventListener' | 'removeEventListener'
>

/** 에뮬레이터 장치를 내주는 가짜 navigator.hid. 데모 모드와 테스트에서 쓴다. */
export function createEmulatedHid(
  connection: ConnectionType,
  options: Pick<EmulatorOptions, 'reenumerateOnReportRateChange'> = {},
): { hid: HidProvider; emulator: Nut87Emulator } {
  const emulator = new Nut87Emulator({ connection, latencyMs: 0, ...options })
  const target = new EventTarget()
  // 실제 WebHID처럼 끊긴 인터페이스마다 disconnect, 새로 잡힌 인터페이스마다 connect 이벤트를 보낸다
  const announce = (type: 'connect' | 'disconnect', devices: HIDDevice[]) =>
    devices.forEach((device) => target.dispatchEvent(Object.assign(new Event(type), { device })))
  emulator.onReenumerate = (previous, next) => {
    announce('disconnect', previous)
    announce('connect', next)
  }
  const hid = {
    requestDevice: async () => emulator.devices,
    getDevices: async () => emulator.devices,
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
  } as unknown as HidProvider
  return { hid, emulator }
}
