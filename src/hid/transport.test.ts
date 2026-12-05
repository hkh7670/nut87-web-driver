import { describe, expect, it } from 'vitest'
import { createMockHidDevice, echoResponder } from '../test/mockHidDevice.ts'
import { Cmd } from './commands.ts'
import { ForbiddenCommandError, HidTimeoutError } from './errors.ts'
import { HidTransport } from './transport.ts'

const sequential = (_cmd: number, addr: number, len: number) =>
  Array.from({ length: len }, (_, i) => (addr + i) & 0xff)

describe('HidTransport.read', () => {
  it('splits a read into 24-byte chunks with increasing address and joins the payload', async () => {
    const mock = createMockHidDevice({ respond: echoResponder(sequential) })
    const transport = new HidTransport(mock.device)

    const data = await transport.read({ cmd: Cmd.GET_DEVICE_INFO, contentSize: 48 })

    expect(mock.sent.map((p) => [p[1], p[2], p[3], p[6]])).toEqual([
      [0x10, 24, 0, 0],
      [0x10, 24, 24, 1],
    ])
    expect([...data]).toEqual(sequential(0, 0, 48))
  })

  it('uses 56-byte chunks when the report size is 64', async () => {
    const mock = createMockHidDevice({ reportCount: 64, respond: echoResponder(sequential, 64) })
    const transport = new HidTransport(mock.device)

    await transport.read({ cmd: Cmd.GET_GAME_MODE, contentSize: 56 })

    expect(mock.sent).toHaveLength(1)
    expect(mock.sent[0]).toHaveLength(64)
  })

  it('ignores responses for other commands while waiting', async () => {
    const mock = createMockHidDevice({
      respond: (packet) => {
        const other = new Uint8Array(32)
        other.set([0x55, 0x99])
        const reply = echoResponder(sequential)(packet) as Uint8Array
        return [other, reply]
      },
    })
    const transport = new HidTransport(mock.device)

    const data = await transport.read({ cmd: Cmd.GET_LED_EFFECT, contentSize: 16 })

    expect(data).toHaveLength(16)
  })
})

describe('HidTransport.write', () => {
  it('sends the payload in chunks and sets the last flag only on the final packet', async () => {
    const mock = createMockHidDevice({ respond: echoResponder() })
    const transport = new HidTransport(mock.device)
    const payload = Uint8Array.from({ length: 50 }, (_, i) => i)

    await transport.write({ cmd: Cmd.SET_KEY, data: payload })

    expect(mock.sent.map((p) => [p[2], p[3], p[6], p[8]])).toEqual([
      [24, 0, 0, 0],
      [24, 24, 0, 24],
      [2, 48, 1, 48],
    ])
  })
})

describe('HidTransport errors', () => {
  it('rejects commands that are not on the whitelist without sending anything', async () => {
    const mock = createMockHidDevice({ respond: echoResponder() })
    const transport = new HidTransport(mock.device)

    await expect(transport.read({ cmd: 0x82, contentSize: 8 })).rejects.toBeInstanceOf(
      ForbiddenCommandError,
    )
    expect(mock.sent).toHaveLength(0)
  })

  it('retries a packet and throws HidTimeoutError when the device never answers', async () => {
    const mock = createMockHidDevice({})
    const transport = new HidTransport(mock.device)

    await expect(
      transport.read({ cmd: Cmd.GET_KEY, contentSize: 4, timeoutMs: 5, maxRetries: 2 }),
    ).rejects.toBeInstanceOf(HidTimeoutError)
    expect(mock.sent).toHaveLength(3)
  })

  it('succeeds when a retry gets an answer', async () => {
    let calls = 0
    const mock = createMockHidDevice({
      respond: (packet) => (++calls === 1 ? null : echoResponder()(packet)),
    })
    const transport = new HidTransport(mock.device)

    await expect(
      transport.read({ cmd: Cmd.GET_KEY, contentSize: 4, timeoutMs: 5 }),
    ).resolves.toHaveLength(4)
  })

  it('returns an empty result instead of throwing when retries are disabled (streaming)', async () => {
    const mock = createMockHidDevice({})
    const transport = new HidTransport(mock.device)

    await expect(
      transport.transfer({ cmd: Cmd.SET_MUSIC_DATA, contentSize: 4, timeoutMs: 5, maxRetries: 0 }),
    ).resolves.toEqual([])
  })
})

describe('HidTransport serialization', () => {
  it('runs concurrent requests one after another', async () => {
    const mock = createMockHidDevice({ respond: echoResponder() })
    const transport = new HidTransport(mock.device)

    await Promise.all([
      transport.read({ cmd: Cmd.GET_KEY, contentSize: 48 }),
      transport.read({ cmd: Cmd.GET_FN_KEY, contentSize: 48 }),
    ])

    expect(mock.sent.map((p) => p[1])).toEqual([0x12, 0x12, 0x16, 0x16])
  })

  it('keeps working after a failed request', async () => {
    const mock = createMockHidDevice({ respond: echoResponder() })
    const transport = new HidTransport(mock.device)

    await expect(transport.read({ cmd: 0x80, contentSize: 4 })).rejects.toThrow()

    await expect(transport.read({ cmd: Cmd.GET_KEY, contentSize: 4 })).resolves.toHaveLength(4)
  })
})

describe('HidTransport.packetSize', () => {
  it('defaults to 32 when the device does not report an output size', () => {
    const mock = createMockHidDevice({})
    ;(mock.device as unknown as { collections: unknown[] }).collections = [{ usagePage: 0xff60 }]

    expect(new HidTransport(mock.device).packetSize).toBe(32)
  })
})

describe('HidTransport.sendPacket', () => {
  it('sends a single header-only packet without waiting for a response', async () => {
    const mock = createMockHidDevice({})
    const transport = new HidTransport(mock.device)

    await transport.sendPacket({ cmd: Cmd.SET_FACTORY_RESET, len: 255 })

    expect(mock.sent).toHaveLength(1)
    expect([...mock.sent[0].slice(0, 4)]).toEqual([0xaa, 0x0f, 255, 0])
  })

  it('refuses forbidden commands', async () => {
    const mock = createMockHidDevice({})
    const transport = new HidTransport(mock.device)

    await expect(transport.sendPacket({ cmd: 0x82, len: 0 })).rejects.toBeInstanceOf(ForbiddenCommandError)
    expect(mock.sent).toHaveLength(0)
  })
})

describe('HidTransport late duplicate replies', () => {
  it('does not let the late reply of a retried chunk fill the next chunk', async () => {
    // 1회차 응답이 타임아웃 뒤에 도착하고, 재시도 응답도 늦게 와서 다음 청크 대기와 겹치는 상황
    const replyFor = (packet: Uint8Array) => echoResponder(sequential)(packet) as Uint8Array
    let chunk0Attempts = 0
    const mock = createMockHidDevice({
      respond: (packet) => {
        const reply = replyFor(packet)
        const isChunk0 = packet[3] === 0
        const delay = isChunk0 ? (chunk0Attempts++ === 0 ? 30 : 25) : 20
        setTimeout(() => mock.emit(reply), delay)
        return null
      },
    })
    const transport = new HidTransport(mock.device)

    const data = await transport.read({ cmd: Cmd.GET_KEY, contentSize: 48, timeoutMs: 20 })

    expect([...data]).toEqual(sequential(0, 0, 48))
  })
})
