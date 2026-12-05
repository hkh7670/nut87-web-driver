import {
  BULK_USAGE_PAGE,
  CONTROL_USAGE_PAGES,
  findModel,
  NUT87_MODELS,
  NUT87_VENDOR_ID,
  type DeviceModel,
} from '../config/nut87.ts'
import type { HidProvider } from './emulator/emulatedHid.ts'
import { Nut87Client } from './nut87Client.ts'
import { RESPONSE_HEADER } from './packet.ts'
import { HidTransport } from './transport.ts'

export const NUT87_FILTERS: HIDDeviceFilter[] = NUT87_MODELS.map((m) => ({
  vendorId: NUT87_VENDOR_ID,
  productId: m.productId,
}))

/** 하드웨어 확인용 정보. 실제 키보드가 어떤 인터페이스를 노출하는지 보여 준다. */
export interface Diagnostics {
  productName: string
  productId: number
  connection: DeviceModel['connection']
  /** 장치가 노출한 모든 인터페이스의 usagePage */
  usagePages: number[]
  controlUsagePage: number
  packetSize: number
  hasBulkInterface: boolean
}

export interface ConnectedKeyboard {
  model: DeviceModel
  control: HIDDevice
  bulk: HIDDevice | null
  client: Nut87Client
  diagnostics: Diagnostics
}

const usagePagesOf = (device: HIDDevice) => device.collections.map((c) => c.usagePage ?? 0)
const hasUsagePage = (device: HIDDevice, pages: readonly number[]) => usagePagesOf(device).some((p) => pages.includes(p))

async function ensureOpen(device: HIDDevice) {
  if (!device.opened) await device.open()
}

/**
 * NUT87을 찾아 연다. mode가 request면 브라우저 장치 선택 창을 띄우고,
 * reconnect면 이미 권한을 받은 장치에서 찾는다. 해당 장치가 없으면 null.
 */
export async function connectKeyboard(hid: HidProvider, mode: 'request' | 'reconnect'): Promise<ConnectedKeyboard | null> {
  const candidates = mode === 'request' ? await hid.requestDevice({ filters: NUT87_FILTERS }) : await hid.getDevices()
  const control = candidates.find((d) => findModel(d) && hasUsagePage(d, CONTROL_USAGE_PAGES))
  const model = control && findModel(control)
  if (!control || !model) return null

  // 보조 인터페이스는 선택 창에 함께 나오지 않을 수 있어 권한 받은 장치 전체에서도 찾는다.
  const granted = mode === 'request' ? await hid.getDevices() : candidates
  const bulk =
    model.connection === 'usb'
      ? ([...candidates, ...granted].find(
          (d) => d.productId === control.productId && hasUsagePage(d, [BULK_USAGE_PAGE]),
        ) ?? null)
      : null

  await ensureOpen(control)
  if (bulk) await ensureOpen(bulk)

  const transport = new HidTransport(control)
  const client = new Nut87Client({
    transport,
    bulkTransport: bulk ? new HidTransport(bulk) : null,
    connection: model.connection,
  })
  const allDevices = [...new Set([...candidates, ...granted])].filter((d) => d.productId === control.productId)
  return {
    model,
    control,
    bulk,
    client,
    diagnostics: {
      productName: control.productName,
      productId: control.productId,
      connection: model.connection,
      usagePages: [...new Set(allDevices.flatMap(usagePagesOf))],
      controlUsagePage: usagePagesOf(control).find((p) => CONTROL_USAGE_PAGES.includes(p)) ?? 0,
      packetSize: transport.packetSize,
      hasBulkInterface: bulk !== null,
    },
  }
}

export async function disconnectKeyboard(keyboard: ConnectedKeyboard): Promise<void> {
  await Promise.all([keyboard.control, keyboard.bulk].filter((d) => d?.opened).map((d) => d!.close()))
}

export type KeyboardNotification = 'disconnect' | 'reset' | 'sleep' | 'wake'

const NOTIFY_CMD = 0xfc
const NOTIFY_KIND: Record<number, KeyboardNotification> = { 0x04: 'disconnect', 0x05: 'reset', 0x06: 'sleep' }
const WAKE_PACKET = [0xa6, 0xff, 0x01]

/** 키보드가 먼저 보내는 알림(2.4G 슬립·깨어남·연결 끊김, 리셋)을 구독한다. 해제 함수를 돌려준다. */
export function listenKeyboardNotifications(device: HIDDevice, onNotify: (kind: KeyboardNotification) => void): () => void {
  const handler = (event: HIDInputReportEvent) => {
    const bytes = new Uint8Array(event.data.buffer, event.data.byteOffset, event.data.byteLength)
    if (bytes[0] === RESPONSE_HEADER && bytes[1] === NOTIFY_CMD && NOTIFY_KIND[bytes[2]]) {
      onNotify(NOTIFY_KIND[bytes[2]])
    } else if (WAKE_PACKET.every((value, i) => bytes[i] === value)) {
      onNotify('wake')
    }
  }
  device.addEventListener('inputreport', handler)
  return () => device.removeEventListener('inputreport', handler)
}

/** 브라우저가 장치 연결 해제를 알리면 호출한다. 해제 함수를 돌려준다. */
export function listenHidDisconnect(hid: HidProvider, device: HIDDevice, onDisconnect: () => void): () => void {
  const handler = (event: HIDConnectionEvent) => {
    if (event.device === device) onDisconnect()
  }
  hid.addEventListener('disconnect', handler)
  return () => hid.removeEventListener('disconnect', handler)
}
