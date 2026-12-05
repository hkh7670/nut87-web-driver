import { Cmd } from '../commands.ts'
import { decodeCustomLed, decodeLedEffect, rgbToRgb565, type Rgb } from '../codecs/lighting.ts'
import { FactoryResetType } from '../commands.ts'
import { HEADER_SIZE, RESPONSE_HEADER } from '../packet.ts'
import { BULK_USAGE_PAGE, type ConnectionType } from '../../config/nut87.ts'
import {
  defaultDeviceInfo,
  defaultFnMatrix,
  defaultGameMode,
  defaultLedEffect,
} from './defaults.ts'

const MACRO_MEMORY_SIZE = 4096
/** 실기기 패킷 크기 (유선·2.4G 모두 64) */
const HARDWARE_REPORT_COUNT = 64
/** 실기기 제어 인터페이스 usagePage */
const CONTROL_USAGE_PAGE = { usb: 0xff68, '2.4g': 0xff60 } as const
/** 실기기에 함께 있는 제어용이 아닌 인터페이스 (일반 키보드, 컨슈머, 0xFF70) */
const OTHER_USAGE_PAGES = [0x0001, 0x000c, 0xff70] as const
const CUSTOM_MODE = 128
const LED_OFF = 0

export interface EmulatorOptions {
  connection?: ConnectionType
  reportCount?: number
  battery?: number
  /** 유선 GIF 보조 인터페이스(0xFF67)를 둘지. 실제 NUT87에는 없다 */
  hasBulkInterface?: boolean
  /** 응답 지연(ms). 0이면 다음 마이크로태스크에 응답한다 */
  latencyMs?: number
  /** 보고율이 바뀌면 실기기처럼 USB 장치가 끊겼다 다시 잡힌다 (새 HIDDevice) */
  reenumerateOnReportRateChange?: boolean
}

/** 게임 모드에서 보고율이 들어 있는 바이트 (코드, 2.4G Hz LE) */
const REPORT_RATE_OFFSETS = [5, 18, 19]

type Region =
  | 'deviceInfo'
  | 'gameMode'
  | 'keymap'
  | 'fnKeymap'
  | 'defaultFn'
  | 'ledEffect'
  | 'customLed'
  | 'macro'

const READ_REGIONS: Partial<Record<number, Region>> = {
  [Cmd.GET_DEVICE_INFO]: 'deviceInfo',
  [Cmd.GET_GAME_MODE]: 'gameMode',
  [Cmd.GET_KEY]: 'keymap',
  [Cmd.GET_FN_KEY]: 'fnKeymap',
  [Cmd.GET_DEFAULT_FN_KEY_MATRIX]: 'defaultFn',
  [Cmd.GET_LED_EFFECT]: 'ledEffect',
  [Cmd.GET_CUSTOM_LED_DATA]: 'customLed',
  [Cmd.GET_MACRO]: 'macro',
}

const WRITE_REGIONS: Partial<Record<number, Region>> = {
  [Cmd.SET_GAME_MODE]: 'gameMode',
  [Cmd.SET_KEY]: 'keymap',
  [Cmd.SET_FN_KEY]: 'fnKeymap',
  [Cmd.SET_LED_EFFECT]: 'ledEffect',
  [Cmd.SET_CUSTOM_LED_DATA]: 'customLed',
  [Cmd.SET_MACRO]: 'macro',
}

/**
 * 공식 프로토콜대로 응답하는 메모리 내 NUT87.
 * 실기기 없이 UI를 개발하고 테스트하기 위한 것이며, 펌웨어 동작을 완벽히 재현하지는 않는다.
 */
export class Nut87Emulator {
  readonly connection: ConnectionType
  readonly reportCount: number
  readonly memory: Record<Region, Uint8Array>
  readonly sentPackets: Uint8Array[] = []
  readonly musicFrames: Uint8Array[] = []
  readonly gifChunks: Uint8Array[] = []
  device: HIDDevice
  /** 유선 GIF 업로드용 보조 인터페이스. hasBulkInterface일 때만 있다 */
  bulkDevice: HIDDevice | null
  /** 응답하지 않는 나머지 인터페이스들 (선택 로직 검증용) */
  otherDevices: HIDDevice[]
  /** 장치가 다시 잡혔을 때 (이전 장치들, 새 장치들) */
  onReenumerate: ((previous: HIDDevice[], next: HIDDevice[]) => void) | null = null
  battery: number
  currentProfile = 1
  private readonly latencyMs: number
  private readonly productId: number
  private readonly productName: string
  /** 다시 잡히면서 사라진 장치: 실제 WebHID처럼 sendReport가 실패한다 */
  private readonly unplugged = new WeakSet<HIDDevice>()
  private readonly hasBulkInterface: boolean
  private readonly reenumerateOnReportRateChange: boolean

  constructor(options: EmulatorOptions = {}) {
    this.connection = options.connection ?? 'usb'
    this.reportCount = options.reportCount ?? HARDWARE_REPORT_COUNT
    this.battery = options.battery ?? 80
    this.latencyMs = options.latencyMs ?? 0
    this.productId = this.connection === 'usb' ? 0x880c : 0xfef9
    this.memory = this.freshMemory()
    this.productName = this.connection === 'usb' ? 'NUT87' : 'NUT87 2.4G'
    this.hasBulkInterface = this.connection === 'usb' && (options.hasBulkInterface ?? false)
    this.reenumerateOnReportRateChange = options.reenumerateOnReportRateChange ?? false
    this.device = this.createDevice(
      this.productName,
      CONTROL_USAGE_PAGE[this.connection],
      this.reportCount,
    )
    this.bulkDevice = this.hasBulkInterface
      ? this.createDevice(this.productName, BULK_USAGE_PAGE, 4104)
      : null
    this.otherDevices = this.createOtherDevices()
  }

  /** 웹앱에 보이는 모든 인터페이스 (실제 WebHID처럼 제어 인터페이스가 맨 앞이 아니다) */
  get devices(): HIDDevice[] {
    return [...this.otherDevices, this.device, ...(this.bulkDevice ? [this.bulkDevice] : [])]
  }

  private createOtherDevices(): HIDDevice[] {
    return OTHER_USAGE_PAGES.map((usagePage) =>
      this.createDevice(this.productName, usagePage, this.reportCount, false),
    )
  }

  /** 기존 장치를 닫고 같은 메모리를 가진 새 HIDDevice로 바꾼다 */
  private reenumerate(): void {
    const previous = this.devices
    previous.forEach((device) => {
      this.unplugged.add(device)
      void device.close()
    })
    this.device = this.createDevice(
      this.productName,
      CONTROL_USAGE_PAGE[this.connection],
      this.reportCount,
    )
    this.bulkDevice = this.hasBulkInterface
      ? this.createDevice(this.productName, BULK_USAGE_PAGE, 4104)
      : null
    this.otherDevices = this.createOtherDevices()
    this.onReenumerate?.(previous, this.devices)
  }

  private changesReportRate(data: Uint8Array, addr: number): boolean {
    return REPORT_RATE_OFFSETS.some((offset) => {
      const index = offset - addr
      return index >= 0 && index < data.length && data[index] !== this.memory.gameMode[offset]
    })
  }

  /** 2.4G 알림(슬립·깨어남·연결 끊김)을 흉내 낸다 */
  notify(kind: 'disconnect' | 'reset' | 'sleep' | 'wake'): void {
    const packets = {
      disconnect: [RESPONSE_HEADER, 0xfc, 0x04],
      reset: [RESPONSE_HEADER, 0xfc, 0x05],
      sleep: [RESPONSE_HEADER, 0xfc, 0x06],
      wake: [0xa6, 0xff, 0x01],
    }
    this.emit(this.device, Uint8Array.from(packets[kind]))
  }

  private freshMemory(): Record<Region, Uint8Array> {
    return {
      deviceInfo: defaultDeviceInfo(this.productId, this.battery),
      gameMode: defaultGameMode(),
      keymap: new Uint8Array(512),
      fnKeymap: defaultFnMatrix(),
      defaultFn: defaultFnMatrix(),
      ledEffect: defaultLedEffect(),
      customLed: new Uint8Array(512),
      macro: new Uint8Array(MACRO_MEMORY_SIZE),
    }
  }

  private createDevice(
    productName: string,
    usagePage: number,
    reportCount: number,
    responds = true,
  ): HIDDevice {
    const target = new EventTarget()
    let opened = false
    const device = {
      vendorId: 0x0c45,
      productId: this.productId,
      productName,
      get opened() {
        return opened
      },
      collections: [
        { usagePage, usage: 1, outputReports: [{ reportId: 0, items: [{ reportCount }] }] },
      ],
      open: async () => {
        opened = true
      },
      close: async () => {
        opened = false
      },
      forget: async () => {
        opened = false
      },
      addEventListener: target.addEventListener.bind(target),
      removeEventListener: target.removeEventListener.bind(target),
      dispatchEvent: target.dispatchEvent.bind(target),
      sendReport: async (_reportId: number, data: BufferSource) => {
        const packet = new Uint8Array(
          data instanceof ArrayBuffer ? data : (data as ArrayBufferView).buffer,
        ).slice()
        if (this.unplugged.has(device as unknown as HIDDevice))
          throw new DOMException('The device must be opened first.', 'InvalidStateError')
        if (!responds) return
        this.sentPackets.push(packet)
        const reply = this.handle(packet, reportCount)
        if (reply) this.schedule(() => this.emit(device as unknown as HIDDevice, reply))
      },
    }
    return device as unknown as HIDDevice
  }

  private schedule(task: () => void) {
    if (this.latencyMs > 0) setTimeout(task, this.latencyMs)
    else queueMicrotask(task)
  }

  private emit(device: HIDDevice, bytes: Uint8Array) {
    const event = new Event('inputreport') as Event & {
      data: DataView
      reportId: number
      device: HIDDevice
    }
    event.data = new DataView(bytes.buffer.slice(0))
    event.reportId = 0
    event.device = device
    ;(device as unknown as EventTarget).dispatchEvent(event)
  }

  private handle(packet: Uint8Array, size: number): Uint8Array | null {
    const cmd = packet[1]
    const len = packet[2]
    const addr = packet[3] | (packet[4] << 8)
    const data = packet.subarray(HEADER_SIZE, HEADER_SIZE + len)

    const readRegion = READ_REGIONS[cmd]
    if (readRegion)
      return this.reply(packet, size, this.memory[readRegion].subarray(addr, addr + len))

    const writeRegion = WRITE_REGIONS[cmd]
    if (writeRegion) {
      if (
        writeRegion === 'gameMode' &&
        this.reenumerateOnReportRateChange &&
        this.changesReportRate(data, addr)
      ) {
        // 실기기: 저장한 뒤 응답 없이 USB 연결을 다시 맺는다
        this.memory.gameMode.set(data, addr)
        this.schedule(() => this.reenumerate())
        return null
      }
      this.memory[writeRegion].set(data, addr)
      return this.reply(packet, size)
    }

    switch (cmd) {
      case Cmd.SET_FACTORY_RESET:
        this.factoryReset(len)
        return null
      case Cmd.GET_ALL_LIGHTS_RGB:
        return this.reply(packet, size, this.liveRgbChunk(addr, len))
      case Cmd.GET_ALL_LIGHTS_RGB_24G:
        return this.liveRgb565Reply(packet, size)
      case Cmd.GET_ALL_LIGHTS_RGB_24G_64:
        return this.liveRgb565ByIdReply(packet, size, data)
      case Cmd.SET_MUSIC_DATA_USB:
      case Cmd.SET_MUSIC_DATA:
      case Cmd.SET_MUSIC_DATA_24G_64:
        this.musicFrames.push(packet)
        return this.reply(packet, size)
      case Cmd.SET_LED_DATA:
        this.gifChunks.push(packet)
        return this.reply(packet, size)
      case Cmd.SET_PROFILE:
        this.currentProfile = packet[2]
        return this.reply(packet, size)
      default:
        return null
    }
  }

  private reply(request: Uint8Array, size: number, data?: Uint8Array): Uint8Array {
    const bytes = new Uint8Array(size)
    bytes.set(request.subarray(0, HEADER_SIZE))
    bytes[0] = RESPONSE_HEADER
    if (data) bytes.set(data.subarray(0, size - HEADER_SIZE), HEADER_SIZE)
    return bytes
  }

  private factoryReset(type: number) {
    const fresh = this.freshMemory()
    const regions: Region[] =
      type === FactoryResetType.KEYS
        ? ['keymap', 'fnKeymap']
        : type === FactoryResetType.LIGHTING
          ? ['ledEffect', 'customLed']
          : type === FactoryResetType.MACROS
            ? ['macro']
            : ['gameMode', 'keymap', 'fnKeymap', 'ledEffect', 'customLed', 'macro']
    regions.forEach((region) => this.memory[region].set(fresh[region]))
  }

  /** 현재 효과에 따라 키마다 보일 색을 계산한다 (실제 애니메이션은 흉내 내지 않는다) */
  currentColors(): Rgb[] {
    const effect = decodeLedEffect(this.memory.ledEffect)
    if (effect.mode === LED_OFF) return Array.from({ length: 128 }, () => ({ r: 0, g: 0, b: 0 }))
    if (effect.mode === CUSTOM_MODE) return decodeCustomLed(this.memory.customLed)
    return Array.from({ length: 128 }, () => effect.color)
  }

  private liveRgbChunk(addr: number, len: number): Uint8Array {
    const colors = this.currentColors()
    const bytes = new Uint8Array(len)
    for (let i = 0; i < len; i++) {
      const offset = addr + i
      const slot = offset >> 2
      const color = colors[slot] ?? { r: 0, g: 0, b: 0 }
      bytes[i] = [slot, color.r, color.g, color.b][offset & 3]
    }
    return bytes
  }

  /**
   * 0x3B (64B 패킷, lightingVersion 1): 요청 데이터는 u16 LE 키 ID 목록, 응답은 같은 주소를 돌려주고
   * byte 5에 배터리, byte 8부터 ID 순서대로 RGB565 BE 색을 싣는다.
   */
  private liveRgb565ByIdReply(request: Uint8Array, size: number, data: Uint8Array): Uint8Array {
    const colors = this.currentColors()
    const payload = new Uint8Array(data.length)
    for (let i = 0; i + 1 < data.length; i += 2) {
      const id = data[i] | (data[i + 1] << 8)
      payload.set(rgbToRgb565(colors[id] ?? { r: 0, g: 0, b: 0 }), i)
    }
    const reply = this.reply(request, size, payload)
    reply[5] = this.battery
    return reply
  }

  /** 0x37: 헤더 [55 37 청크 배터리], 데이터는 byte 4부터 RGB565 BE */
  private liveRgb565Reply(request: Uint8Array, size: number): Uint8Array {
    const chunk = request[2]
    const payloadSize = size - 4
    const colors = this.currentColors().flatMap((color) => rgbToRgb565(color))
    const bytes = new Uint8Array(size)
    bytes.set([RESPONSE_HEADER, Cmd.GET_ALL_LIGHTS_RGB_24G, chunk, this.battery])
    bytes.set(colors.slice(chunk * payloadSize, (chunk + 1) * payloadSize), 4)
    return bytes
  }
}
