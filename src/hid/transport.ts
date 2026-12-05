import { isAllowedCommand } from './commands.ts'
import { ForbiddenCommandError, HidAbortError, HidTimeoutError } from './errors.ts'
import { buildPacket, DEFAULT_PACKET_SIZE, HEADER_SIZE, parseResponse } from './packet.ts'

export const DEFAULT_TIMEOUT_MS = 500
export const DEFAULT_MAX_RETRIES = 3

export interface TransferOptions {
  cmd: number
  /** 전체 논리 데이터 크기. 읽기에서는 받을 크기, 쓰기에서는 data 길이가 기본값이다. */
  contentSize?: number
  addrStart?: number
  data?: Uint8Array
  timeoutMs?: number
  /** 0이면 응답이 없어도 예외 없이 빈 결과를 돌려준다 (스트리밍용). */
  maxRetries?: number
  /** 헤더 길이. customHeader를 쓰면 그 길이에 맞춘다. */
  headerSize?: number
  extraHeader?: readonly (number | undefined)[]
  /** 청크마다 헤더를 직접 만든다. */
  customHeader?: (chunkIndex: number, chunkCount: number) => ArrayLike<number>
  responseCmd?: number
  /** false면 마지막 패킷 플래그를 보내지 않는다. */
  markLastPacket?: boolean
  /** true면 응답 주소가 요청 주소와 같아야 한다. */
  checkAddr?: boolean
  parseAddr?: (bytes: Uint8Array) => number
  /** 응답을 기다리지 않는다 (공장 초기화 등). */
  skipResponse?: boolean
  signal?: AbortSignal
}

const DEFAULT_CONTENT_SIZE = 24

/**
 * 한 HID 인터페이스에 대한 요청/응답 전송기.
 * 응답에는 시퀀스 번호가 없어 명령 번호로만 짝을 맞추므로, 모든 요청을 큐로 직렬화한다.
 */
export class HidTransport {
  private queue: Promise<unknown> = Promise.resolve()

  readonly device: HIDDevice

  constructor(device: HIDDevice) {
    this.device = device
  }

  get packetSize(): number {
    return this.device.collections?.[0]?.outputReports?.[0]?.items?.[0]?.reportCount ?? DEFAULT_PACKET_SIZE
  }

  /** 여러 패킷에 걸친 데이터를 읽어 contentSize 만큼의 바이트로 돌려준다. */
  async read(options: TransferOptions & { contentSize: number }): Promise<Uint8Array> {
    const headerSize = options.headerSize ?? HEADER_SIZE
    const responses = await this.transfer(options)
    return joinPayload(responses, headerSize, options.contentSize)
  }

  async write(options: TransferOptions & { data: Uint8Array }): Promise<Uint8Array[]> {
    return this.transfer(options)
  }

  /** 응답을 기다리지 않는 헤더만 있는 단일 패킷 (예: 공장 초기화는 byte2에 타입을 싣는다). */
  sendPacket(spec: { cmd: number; len: number; addr?: number }): Promise<void> {
    return this.enqueue(async () => {
      if (!isAllowedCommand(spec.cmd)) throw new ForbiddenCommandError(spec.cmd)
      const packet = buildPacket({ cmd: spec.cmd, len: spec.len, addr: spec.addr ?? 0, size: this.packetSize })
      await this.device.sendReport(0, packet)
    })
  }

  /** 요청을 큐에 넣고 응답 패킷 원본 배열을 돌려준다. */
  transfer(options: TransferOptions): Promise<Uint8Array[]> {
    return this.enqueue(() => this.runTransfer(options))
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task)
    this.queue = run.catch(() => undefined)
    return run
  }

  private async runTransfer(options: TransferOptions): Promise<Uint8Array[]> {
    const { cmd, data } = options
    if (!isAllowedCommand(cmd)) throw new ForbiddenCommandError(cmd)

    const size = this.packetSize
    const headerSize = options.headerSize ?? HEADER_SIZE
    const chunkSize = size - headerSize
    const contentSize = options.contentSize ?? data?.length ?? DEFAULT_CONTENT_SIZE
    const chunkCount = Math.max(1, Math.ceil(contentSize / chunkSize))
    const addrStart = options.addrStart ?? 0
    const markLast = options.markLastPacket ?? true
    const responses: Uint8Array[] = []

    for (let index = 0; index < chunkCount; index++) {
      throwIfAborted(options.signal)
      const addr = addrStart + index * chunkSize
      const isFinal = index === chunkCount - 1
      const packet = buildPacket({
        cmd,
        len: isFinal ? contentSize - index * chunkSize : chunkSize,
        addr,
        data: data?.slice(index * chunkSize, index * chunkSize + chunkSize),
        size,
        isLast: markLast && isFinal,
        extraHeader: options.extraHeader,
        customHeader: options.customHeader?.(index, chunkCount),
      })

      if (options.skipResponse) {
        await this.device.sendReport(0, packet)
        continue
      }

      const result = await this.sendWithRetry(packet, addr, options)
      if (!result) return []
      responses.push(result.response)
      if (result.wasRetried) await drainLateReplies(options)
    }
    return responses
  }

  private async sendWithRetry(
    packet: Uint8Array<ArrayBuffer>,
    addr: number,
    options: TransferOptions,
  ): Promise<{ response: Uint8Array; wasRetried: boolean } | null> {
    const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      throwIfAborted(options.signal)
      const pending = waitForResponse(this.device, {
        cmd: options.responseCmd ?? options.cmd,
        addr: options.checkAddr ? addr : undefined,
        parseAddr: options.parseAddr,
        timeoutMs,
        signal: options.signal,
      })
      // 응답 리스너를 먼저 걸어 두고 보내야 빠른 응답을 놓치지 않는다.
      pending.catch(() => undefined)
      await this.device.sendReport(0, packet)
      try {
        return { response: await pending, wasRetried: attempt > 0 }
      } catch (error) {
        if (error instanceof HidAbortError) throw error
        if (maxRetries === 0) return null
      }
    }
    throw new HidTimeoutError(options.cmd, maxRetries + 1)
  }
}

function waitForResponse(
  device: HIDDevice,
  options: {
    cmd: number
    addr?: number
    parseAddr?: (bytes: Uint8Array) => number
    timeoutMs: number
    signal?: AbortSignal
  },
): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer)
      device.removeEventListener('inputreport', onReport)
      options.signal?.removeEventListener('abort', onAbort)
    }
    const onAbort = () => {
      cleanup()
      reject(new HidAbortError())
    }
    const onReport = (event: HIDInputReportEvent) => {
      const bytes = new Uint8Array(event.data.buffer, event.data.byteOffset, event.data.byteLength)
      const response = parseResponse(bytes)
      if (!response || response.cmd !== options.cmd) return
      if (options.addr !== undefined) {
        const addr = options.parseAddr ? options.parseAddr(bytes) : response.addr
        if (addr !== options.addr) return
      }
      cleanup()
      resolve(bytes.slice())
    }
    const timer = setTimeout(() => {
      cleanup()
      reject(new Error('timeout'))
    }, options.timeoutMs)

    if (options.signal?.aborted) {
      onAbort()
      return
    }
    options.signal?.addEventListener('abort', onAbort)
    device.addEventListener('inputreport', onReport)
  })
}

/**
 * 응답에는 시퀀스 번호가 없다. 재시도한 패킷은 늦은 1회차 응답과 재시도 응답이 둘 다 올 수 있으므로,
 * 리스너 없이 한 타임아웃만큼 기다려 남은 응답을 버린다. 그러지 않으면 다음 청크가 이전 청크 데이터로 채워진다.
 */
function drainLateReplies(options: TransferOptions): Promise<void> {
  const delay = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  return new Promise((resolve) => setTimeout(resolve, delay))
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new HidAbortError()
}

/** 응답 패킷들의 데이터 부분을 이어 붙여 contentSize로 자른다. */
export function joinPayload(responses: Uint8Array[], headerSize: number, contentSize: number): Uint8Array {
  const joined = new Uint8Array(contentSize)
  let offset = 0
  for (const response of responses) {
    const chunk = response.subarray(headerSize, headerSize + (contentSize - offset))
    joined.set(chunk, offset)
    offset += chunk.length
    if (offset >= contentSize) break
  }
  return joined
}
