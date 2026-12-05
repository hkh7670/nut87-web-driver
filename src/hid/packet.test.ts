import { describe, expect, it } from 'vitest'
import { buildPacket, parseResponse } from './packet.ts'

describe('buildPacket', () => {
  it('writes header, little-endian address and payload at byte 8', () => {
    const packet = buildPacket({ cmd: 0x22, len: 3, addr: 0x0130, data: [1, 2, 3], size: 32 })

    expect(packet).toHaveLength(32)
    expect([...packet.slice(0, 11)]).toEqual([0xaa, 0x22, 3, 0x30, 0x01, 0, 0, 0, 1, 2, 3])
  })

  it('sets byte 6 when it is the last packet', () => {
    const packet = buildPacket({ cmd: 0x12, len: 8, addr: 0, size: 32, isLast: true })

    expect(packet[6]).toBe(1)
  })

  it('applies extra header bytes 5..7 and lets byte 6 override the last flag', () => {
    const packet = buildPacket({ cmd: 0x32, len: 0, addr: 0, size: 32, isLast: true, extraHeader: [7, 0] })

    expect([packet[5], packet[6]]).toEqual([7, 0])
  })

  it('keeps the last flag when only byte 5 is overridden', () => {
    const packet = buildPacket({ cmd: 0x32, len: 0, addr: 0, size: 32, isLast: true, extraHeader: [7] })

    expect([packet[5], packet[6]]).toEqual([7, 1])
  })

  it('uses a custom header verbatim and appends data right after it', () => {
    const packet = buildPacket({ cmd: 0x37, len: 0, addr: 0, size: 32, customHeader: [0xaa, 0x37, 2, 0], data: [9] })

    expect([...packet.slice(0, 5)]).toEqual([0xaa, 0x37, 2, 0, 9])
  })
})

describe('parseResponse', () => {
  it('parses a 0x55 response', () => {
    const bytes = new Uint8Array(32)
    bytes.set([0x55, 0x10, 24, 0x18, 0x00, 0, 1, 0, 42])

    expect(parseResponse(bytes)).toEqual({ cmd: 0x10, lenOrType: 24, addr: 24, data: bytes.slice(8) })
  })

  it('returns null for a packet that is not a response', () => {
    expect(parseResponse(new Uint8Array([0xa6, 0xff, 0x01]))).toBeNull()
  })
})
