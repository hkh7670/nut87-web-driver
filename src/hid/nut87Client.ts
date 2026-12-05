import { NUT87_KEYS, type ConnectionType } from '../config/nut87.ts'
import { decodeDeviceInfo, DEVICE_INFO_SIZE, type DeviceInfo } from './codecs/deviceInfo.ts'
import { decodeGameMode, encodeGameMode, GAME_MODE_SIZE, type GameMode } from './codecs/gameMode.ts'
import { collectFunctionIds, decodeKeymap, encodeKeymap, KEYMAP_SIZE, type KeySlot } from './codecs/keymap.ts'
import {
  CUSTOM_LED_SIZE,
  decodeCustomLed,
  decodeLedEffect,
  encodeCustomLed,
  encodeLedEffect,
  LED_EFFECT_SIZE,
  rgb565ToRgb,
  rgbToRgb565,
  type LedEffect,
  type Rgb,
} from './codecs/lighting.ts'
import {
  decodeMacroActions,
  decodeMacroCount,
  decodeMacroOffsets,
  encodeMacros,
  MACRO_TABLE_SIZE,
  type DeviceMacro,
} from './codecs/macro.ts'
import { Cmd, type FactoryResetType } from './commands.ts'
import { FirmwareCorruptedError, HidAbortError } from './errors.ts'
import { HEADER_SIZE } from './packet.ts'
import { joinPayload, type HidTransport } from './transport.ts'

export type KeymapLayer = 'base' | 'fn'

export interface DeviceSnapshot {
  deviceInfo: DeviceInfo
  gameMode: GameMode
  keymap: KeySlot[]
  fnKeymap: KeySlot[]
  /** 펌웨어 기본 Fn 레이어. 읽지 못하면 null */
  defaultFnKeymap: KeySlot[] | null
  /** 기능 탭에 보여 줄 기능 ID (기본 Fn 레이어에 있는 것만) */
  functionIds: number[]
  ledEffect: LedEffect
  customLed: Rgb[]
  macros: DeviceMacro[]
  /** 포인터가 매크로 영역을 벗어났거나 읽지 못해 건너뛴 매크로 ID. 다시 쓰면 지워진다. */
  unreadableMacroIds: number[]
}

export interface MacroReadResult {
  macros: DeviceMacro[]
  unreadableMacroIds: number[]
}

export interface GifUpload {
  frames: number
  /** 프레임 간격 값 (공식: 106 - 속도) */
  delay: number
  /** 프레임마다 키 순서(NUT87_KEYS)대로 이어 붙인 색상 */
  colors: readonly Rgb[]
}

export interface MusicFrameEntry {
  slot: number
  color: Rgb
}

const SLOW_TIMEOUT_MS = 2000
const NORMAL_TIMEOUT_MS = 500
const USB_MUSIC_TIMEOUT_MS = 50
const WIRELESS_STREAM_TIMEOUT_MS = 10
const RESET_SETTLE_MS = 100
const SHORT_HEADER_SIZE = 4
const MACRO_HEADER_SIZE = 4
const MACRO_ACTION_SIZE = 4

export interface Nut87ClientOptions {
  transport: HidTransport
  /** 유선 GIF 업로드용 보조 인터페이스 (usagePage 0xFF67) */
  bulkTransport: HidTransport | null
  connection: ConnectionType
}

/** NUT87 명령을 데이터 모델 단위로 감싼 API. 공식 웹드라이버의 명령 함수와 같은 순서·형식으로 보낸다. */
export class Nut87Client {
  readonly connection: ConnectionType
  private readonly transport: HidTransport
  private readonly bulkTransport: HidTransport | null
  private frameVersion = 0
  private lightingVersion = 0
  private macroSpaceSize: number | null = null

  constructor(options: Nut87ClientOptions) {
    this.transport = options.transport
    this.bulkTransport = options.bulkTransport
    this.connection = options.connection
  }

  private get timeoutMs(): number {
    return this.frameVersion === 1 ? SLOW_TIMEOUT_MS : NORMAL_TIMEOUT_MS
  }

  async initialize(): Promise<DeviceSnapshot> {
    const deviceInfo = await this.readDeviceInfo()
    if (deviceInfo.isFirmwareCorrupted) throw new FirmwareCorruptedError()
    const gameMode = await this.readGameMode()
    const keymap = await this.readKeymap('base')
    const fnKeymap = await this.readKeymap('fn')
    const defaultFnKeymap = await this.readDefaultFnKeymap()
    const ledEffect = await this.readLedEffect()
    const customLed = await this.readCustomLed()
    const { macros, unreadableMacroIds } = await this.readMacrosWithErrors()
    return {
      deviceInfo,
      gameMode,
      keymap,
      fnKeymap,
      defaultFnKeymap,
      functionIds: defaultFnKeymap ? collectFunctionIds(defaultFnKeymap, deviceInfo.frameVersion) : [],
      ledEffect,
      customLed,
      macros,
      unreadableMacroIds,
    }
  }

  async readDeviceInfo(): Promise<DeviceInfo> {
    const bytes = await this.transport.read({ cmd: Cmd.GET_DEVICE_INFO, contentSize: DEVICE_INFO_SIZE })
    const info = decodeDeviceInfo(bytes)
    this.frameVersion = info.frameVersion
    this.lightingVersion = info.lightingVersion
    this.macroSpaceSize = info.macroSpaceSize
    return info
  }

  async readGameMode(): Promise<GameMode> {
    const bytes = await this.transport.read({ cmd: Cmd.GET_GAME_MODE, contentSize: GAME_MODE_SIZE, timeoutMs: this.timeoutMs })
    return decodeGameMode(bytes)
  }

  async writeGameMode(mode: GameMode): Promise<void> {
    await this.transport.write({ cmd: Cmd.SET_GAME_MODE, data: encodeGameMode(mode), timeoutMs: this.timeoutMs })
  }

  async readKeymap(layer: KeymapLayer): Promise<KeySlot[]> {
    const cmd = layer === 'base' ? Cmd.GET_KEY : Cmd.GET_FN_KEY
    return decodeKeymap(await this.transport.read({ cmd, contentSize: KEYMAP_SIZE, timeoutMs: this.timeoutMs }))
  }

  async writeKeymap(layer: KeymapLayer, slots: readonly KeySlot[]): Promise<void> {
    const cmd = layer === 'base' ? Cmd.SET_KEY : Cmd.SET_FN_KEY
    const timeoutMs = this.frameVersion === 1 ? SLOW_TIMEOUT_MS : 1000
    await this.transport.write({ cmd, data: encodeKeymap(slots), timeoutMs })
  }

  /** 지원하지 않는 펌웨어도 있어 실패하면 null을 돌려준다 (공식도 실패를 허용한다). */
  async readDefaultFnKeymap(): Promise<KeySlot[] | null> {
    try {
      const bytes = await this.transport.read({
        cmd: Cmd.GET_DEFAULT_FN_KEY_MATRIX,
        contentSize: KEYMAP_SIZE,
        maxRetries: 1,
        timeoutMs: this.timeoutMs,
      })
      return decodeKeymap(bytes)
    } catch {
      return null
    }
  }

  async readLedEffect(): Promise<LedEffect> {
    const bytes = await this.transport.read({ cmd: Cmd.GET_LED_EFFECT, contentSize: LED_EFFECT_SIZE, timeoutMs: this.timeoutMs })
    return decodeLedEffect(bytes)
  }

  async writeLedEffect(effect: LedEffect): Promise<void> {
    await this.transport.write({ cmd: Cmd.SET_LED_EFFECT, data: encodeLedEffect(effect), timeoutMs: this.timeoutMs })
  }

  async readCustomLed(): Promise<Rgb[]> {
    const bytes = await this.transport.read({ cmd: Cmd.GET_CUSTOM_LED_DATA, contentSize: CUSTOM_LED_SIZE, timeoutMs: this.timeoutMs })
    return decodeCustomLed(bytes)
  }

  async writeCustomLed(colors: readonly Rgb[]): Promise<void> {
    await this.transport.write({ cmd: Cmd.SET_CUSTOM_LED_DATA, data: encodeCustomLed(colors), timeoutMs: SLOW_TIMEOUT_MS })
  }

  async readMacros(): Promise<DeviceMacro[]> {
    return (await this.readMacrosWithErrors()).macros
  }

  /** 공식처럼 읽지 못한 매크로는 건너뛰되, 무엇을 건너뛰었는지 함께 돌려준다. */
  async readMacrosWithErrors(): Promise<MacroReadResult> {
    const limit = MACRO_TABLE_SIZE + (await this.requireMacroSpaceSize())
    const table = await this.transport.read({ cmd: Cmd.GET_MACRO, contentSize: MACRO_TABLE_SIZE, timeoutMs: this.timeoutMs })
    const macros: DeviceMacro[] = []
    const unreadableMacroIds: number[] = []
    for (const { macroId, offset } of decodeMacroOffsets(table)) {
      const macro = await this.readMacroAt(macroId, offset, limit)
      if (macro) macros.push(macro)
      else unreadableMacroIds.push(macroId)
    }
    return { macros, unreadableMacroIds }
  }

  private async readMacroAt(macroId: number, offset: number, limit: number): Promise<DeviceMacro | null> {
    const headerEnd = offset + MACRO_HEADER_SIZE
    if (offset < MACRO_TABLE_SIZE || headerEnd > limit) return null
    try {
      const header = await this.transport.read({ cmd: Cmd.GET_MACRO, contentSize: MACRO_HEADER_SIZE, addrStart: offset, timeoutMs: this.timeoutMs })
      const count = decodeMacroCount(header)
      if (count === 0) return { macroId, actions: [] }
      if (headerEnd + count * MACRO_ACTION_SIZE > limit) return null
      const body = await this.transport.read({
        cmd: Cmd.GET_MACRO,
        contentSize: count * MACRO_ACTION_SIZE,
        addrStart: headerEnd,
        timeoutMs: this.timeoutMs,
      })
      return { macroId, actions: decodeMacroActions(body) }
    } catch (error) {
      if (error instanceof HidAbortError) throw error
      return null
    }
  }

  /** 매크로 블록 전체 크기가 장치 매크로 공간을 넘으면 아무것도 보내지 않고 거부한다 (공식 UI와 같은 기준). */
  async writeMacros(macros: readonly DeviceMacro[]): Promise<void> {
    const { table, blobs } = encodeMacros(macros)
    const capacity = await this.requireMacroSpaceSize()
    if (blobs.length > capacity) {
      throw new RangeError(`Macros need ${blobs.length} bytes but the keyboard has ${capacity}`)
    }
    await this.transport.write({ cmd: Cmd.SET_MACRO, data: table, markLastPacket: false, timeoutMs: this.timeoutMs })
    if (blobs.length === 0) return
    await this.transport.write({ cmd: Cmd.SET_MACRO, data: blobs, addrStart: MACRO_TABLE_SIZE, timeoutMs: this.timeoutMs })
  }

  private async requireMacroSpaceSize(): Promise<number> {
    if (this.macroSpaceSize === null) await this.readDeviceInfo()
    return this.macroSpaceSize ?? 0
  }

  async factoryReset(type: (typeof FactoryResetType)[keyof typeof FactoryResetType]): Promise<void> {
    await this.transport.sendPacket({ cmd: Cmd.SET_FACTORY_RESET, len: type })
    await new Promise((resolve) => setTimeout(resolve, RESET_SETTLE_MS))
  }

  async setProfile(profile: number): Promise<boolean> {
    const responses = await this.transport.transfer({
      cmd: Cmd.SET_PROFILE,
      contentSize: 1,
      customHeader: () => [0xaa, Cmd.SET_PROFILE, profile],
      timeoutMs: SLOW_TIMEOUT_MS,
    })
    return responses[0]?.[2] === profile
  }

  /** 키보드에 지금 보이는 색상(키 value → 색)과, 2.4G라면 배터리 잔량을 읽는다. */
  async readLiveColors(signal?: AbortSignal): Promise<{ colors: Map<number, Rgb>; battery: number | null }> {
    if (this.connection === 'usb') {
      const request = new Uint8Array(CUSTOM_LED_SIZE)
      for (let slot = 0; slot < 128; slot++) request[slot * 4] = slot
      const bytes = await this.transport.read({
        cmd: Cmd.GET_ALL_LIGHTS_RGB,
        contentSize: CUSTOM_LED_SIZE,
        data: request,
        timeoutMs: this.timeoutMs,
        signal,
      })
      const colors = new Map(decodeCustomLed(bytes).map((color, slot) => [slot, color]))
      return { colors, battery: null }
    }
    if (this.transport.packetSize === 64 && this.lightingVersion === 1) return this.readLiveColors64(signal)
    return this.readLiveColors24G(signal)
  }

  private async readLiveColors64(signal?: AbortSignal) {
    const ids = NUT87_KEYS.map((key) => key.value)
    const request = new Uint8Array(ids.flatMap((id) => [id & 0xff, (id >> 8) & 0xff]))
    const responses = await this.transport.transfer({
      cmd: Cmd.GET_ALL_LIGHTS_RGB_24G_64,
      data: request,
      checkAddr: true,
      timeoutMs: SLOW_TIMEOUT_MS,
      signal,
    })
    const payload = joinPayload(responses, HEADER_SIZE, request.length)
    const colors = new Map(ids.map((id, i) => [id, rgb565ToRgb(payload[i * 2], payload[i * 2 + 1])]))
    return { colors, battery: responses[0]?.[5] ?? null }
  }

  private async readLiveColors24G(signal?: AbortSignal) {
    const keys = NUT87_KEYS
    const chunkSize = this.transport.packetSize - SHORT_HEADER_SIZE
    const chunkCount = Math.ceil((keys.length * 2 + 1) / chunkSize)
    const responses: Uint8Array[] = []
    for (let chunk = 0; chunk < chunkCount; chunk++) {
      const reply = await this.transport.transfer({
        cmd: Cmd.GET_ALL_LIGHTS_RGB_24G,
        contentSize: chunkSize,
        data: new Uint8Array(chunkSize),
        headerSize: SHORT_HEADER_SIZE,
        customHeader: () => [0xaa, Cmd.GET_ALL_LIGHTS_RGB_24G, chunk, 0],
        timeoutMs: this.timeoutMs,
        signal,
      })
      responses.push(...reply)
    }
    const payload = joinPayload(responses, SHORT_HEADER_SIZE, keys.length * 2)
    const colors = new Map(keys.map((key, i) => [key.value, rgb565ToRgb(payload[i * 2], payload[i * 2 + 1])]))
    return { colors, battery: responses[0]?.[3] ?? null }
  }

  /**
   * 음악/AI 조명 한 프레임을 보낸다. 실시간 스트림이라 응답이 없거나 늦으면 해당 청크를 버린다.
   * level은 공식의 음량 레벨 값(byte 5)이다.
   */
  async sendMusicFrame(entries: readonly MusicFrameEntry[], level: number): Promise<void> {
    if (this.connection === 'usb') {
      const data = new Uint8Array(entries.flatMap(({ slot, color }) => [slot, color.r, color.g, color.b]))
      await this.sendChunks(Cmd.SET_MUSIC_DATA_USB, data, HEADER_SIZE, (chunk, count, start, length) => ({
        addrStart: start,
        contentSize: length,
        extraHeader: chunk === count - 1 ? [level] : [level, 0],
        timeoutMs: this.frameVersion === 1 ? SLOW_TIMEOUT_MS : USB_MUSIC_TIMEOUT_MS,
        maxRetries: 0,
      }))
      return
    }
    const rgb565 = new Uint8Array(entries.flatMap(({ color }) => rgbToRgb565(color)))
    if (this.transport.packetSize === 64 && this.lightingVersion === 1) {
      await this.sendChunks(Cmd.SET_MUSIC_DATA_24G_64, rgb565, HEADER_SIZE, (chunk, count, start, length) => ({
        addrStart: start,
        contentSize: length,
        extraHeader: [level],
        markLastPacket: chunk === count - 1,
        timeoutMs: WIRELESS_STREAM_TIMEOUT_MS,
        maxRetries: 0,
      }))
      return
    }
    await this.sendChunks(Cmd.SET_MUSIC_DATA, rgb565, SHORT_HEADER_SIZE, (chunk, _count, _start, _length, size) => ({
      contentSize: size,
      headerSize: SHORT_HEADER_SIZE,
      customHeader: () => [0xaa, Cmd.SET_MUSIC_DATA, chunk, level],
      timeoutMs: WIRELESS_STREAM_TIMEOUT_MS,
      maxRetries: 0,
    }))
  }

  /** GIF 조명 데이터를 올린다. 유선은 보조 인터페이스(0xFF67)로 보낸다. */
  async uploadGif(gif: GifUpload, onProgress?: (percent: number) => void): Promise<void> {
    // 공식과 같이: 유선에서 0xFF67 보조 인터페이스가 있으면 그쪽으로, 없으면(실제 NUT87) 제어 인터페이스로 보낸다.
    const transport = (this.connection === 'usb' && this.bulkTransport) || this.transport
    const header = [gif.frames & 0xff, (gif.frames >> 8) & 0xff, gif.delay & 0xff, (gif.delay >> 8) & 0xff]
    const data = new Uint8Array([...header, ...gif.colors.flatMap((c) => [c.r, c.g, c.b])])
    const chunkSize = transport.packetSize - HEADER_SIZE
    const total = Math.ceil(data.length / chunkSize)
    for (let index = 0; index < total; index++) {
      const chunk = new Uint8Array(chunkSize)
      chunk.set(data.subarray(index * chunkSize, (index + 1) * chunkSize))
      await transport.transfer({
        cmd: Cmd.SET_LED_DATA,
        contentSize: chunkSize,
        data: chunk,
        addrStart: index,
        customHeader: () => [0xaa, Cmd.SET_LED_DATA, (index >> 8) & 0xff, index & 0xff, (total >> 8) & 0xff, total & 0xff, 0, 0],
        checkAddr: this.frameVersion === 1 && this.connection === '2.4g',
        parseAddr: (bytes) => (bytes[2] << 8) | bytes[3],
        timeoutMs: SLOW_TIMEOUT_MS,
      })
      onProgress?.(Math.floor(((index + 1) / total) * 100))
    }
  }

  /** 데이터를 패킷 크기에 맞게 나눠 청크마다 별도 요청으로 보낸다 (공식 스트리밍 방식). */
  private async sendChunks(
    cmd: number,
    data: Uint8Array,
    headerSize: number,
    optionsFor: (
      chunk: number,
      count: number,
      start: number,
      length: number,
      size: number,
    ) => Omit<Parameters<HidTransport['transfer']>[0], 'cmd' | 'data'>,
  ): Promise<void> {
    const size = this.transport.packetSize - headerSize
    const count = Math.ceil(data.length / size)
    for (let chunk = 0; chunk < count; chunk++) {
      const start = chunk * size
      const slice = data.subarray(start, start + size)
      const padded = new Uint8Array(size)
      padded.set(slice)
      await this.transport.transfer({ cmd, data: padded, ...optionsFor(chunk, count, start, slice.length, size) })
    }
  }
}
