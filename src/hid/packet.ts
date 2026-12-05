export const REQUEST_HEADER = 0xaa
export const RESPONSE_HEADER = 0x55
export const HEADER_SIZE = 8
export const DEFAULT_PACKET_SIZE = 32

export interface PacketSpec {
  cmd: number
  /** 이 패킷에 실린 데이터 길이 (byte 2) */
  len: number
  /** 논리 버퍼 안의 바이트 오프셋 (byte 3-4, LE) */
  addr: number
  data?: ArrayLike<number>
  size: number
  isLast?: boolean
  /** byte 5..7을 덮어쓴다. byte 6을 지정하면 마지막 패킷 플래그 대신 쓰인다. */
  extraHeader?: readonly (number | undefined)[]
  /** 헤더 전체를 직접 지정한다. 데이터는 헤더 바로 뒤에 붙는다. */
  customHeader?: ArrayLike<number>
}

export function buildPacket(spec: PacketSpec): Uint8Array<ArrayBuffer> {
  const packet = new Uint8Array(spec.size)
  if (spec.customHeader) {
    packet.set(spec.customHeader, 0)
    if (spec.data) packet.set(spec.data, spec.customHeader.length)
    return packet
  }

  packet[0] = REQUEST_HEADER
  packet[1] = spec.cmd
  packet[2] = spec.len
  packet[3] = spec.addr & 0xff
  packet[4] = (spec.addr >> 8) & 0xff

  const extra = spec.extraHeader ?? []
  extra.slice(0, 3).forEach((value, index) => {
    if (value !== undefined) packet[5 + index] = value & 0xff
  })
  if (extra[1] === undefined) packet[6] = spec.isLast ? 1 : 0

  if (spec.data) packet.set(spec.data, HEADER_SIZE)
  return packet
}

export interface HidResponse {
  cmd: number
  lenOrType: number
  addr: number
  data: Uint8Array
}

export function parseResponse(bytes: Uint8Array): HidResponse | null {
  if (bytes[0] !== RESPONSE_HEADER) return null
  return {
    cmd: bytes[1],
    lenOrType: bytes[2],
    addr: bytes[3] | (bytes[4] << 8),
    data: bytes.slice(HEADER_SIZE),
  }
}
