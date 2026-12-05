/**
 * 테스트용 최소 HIDDevice 대역.
 * 보낸 패킷을 기록하고, responder가 돌려준 응답을 inputreport 이벤트로 비동기 전달한다.
 */
export type Responder = (packet: Uint8Array) => Uint8Array | Uint8Array[] | null

export interface MockHidDevice {
  device: HIDDevice
  sent: Uint8Array[]
  emit: (bytes: Uint8Array) => void
}

export function createMockHidDevice(options: {
  reportCount?: number
  usagePage?: number
  respond?: Responder
}): MockHidDevice {
  const { reportCount = 32, usagePage = 0xff60, respond } = options
  const target = new EventTarget()
  const sent: Uint8Array[] = []

  const emit = (bytes: Uint8Array) => {
    const event = new Event('inputreport') as Event & { data: DataView; reportId: number }
    event.data = new DataView(bytes.buffer.slice(0))
    event.reportId = 0
    target.dispatchEvent(event)
  }

  const device = {
    opened: true,
    vendorId: 0x0c45,
    productId: 0x880c,
    productName: 'NUT87',
    collections: [
      {
        usagePage,
        usage: 1,
        outputReports: [{ reportId: 0, items: [{ reportCount }] }],
      },
    ],
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    async sendReport(_reportId: number, data: BufferSource) {
      const packet = new Uint8Array(data as ArrayBuffer)
      sent.push(packet)
      const reply = respond?.(packet)
      if (!reply) return
      const replies = Array.isArray(reply) ? reply : [reply]
      queueMicrotask(() => replies.forEach(emit))
    },
  } as unknown as HIDDevice

  return { device, sent, emit }
}

/** 요청 패킷을 그대로 0x55 헤더로 되돌려 주는 응답 생성기. data는 주소 기반으로 채운다. */
export function echoResponder(
  dataAt: (cmd: number, addr: number, len: number) => number[] = () => [],
  size = 32,
): Responder {
  return (packet) => {
    const reply = new Uint8Array(size)
    reply.set(packet.slice(0, 8))
    reply[0] = 0x55
    const addr = packet[3] | (packet[4] << 8)
    reply.set(dataAt(packet[1], addr, packet[2]).slice(0, size - 8), 8)
    return reply
  }
}
