/**
 * NUT87 HID 명령 번호. 공식 웹드라이버의 명령 표(docs/protocol.md §3)에서 가져왔다.
 * 펌웨어 업데이트(OTA 0x80~0x88), 플래시 다운로드, 캘리브레이션 명령은 의도적으로 정의하지 않는다.
 */
export const Cmd = {
  SET_FACTORY_RESET: 0x0f,
  GET_DEVICE_INFO: 0x10,
  GET_GAME_MODE: 0x11,
  GET_KEY: 0x12,
  GET_LED_EFFECT: 0x13,
  GET_CUSTOM_LED_DATA: 0x14,
  GET_MACRO: 0x15,
  GET_FN_KEY: 0x16,
  GET_DEFAULT_FN_KEY_MATRIX: 0x1c,
  SET_GAME_MODE: 0x21,
  SET_KEY: 0x22,
  SET_LED_EFFECT: 0x23,
  SET_CUSTOM_LED_DATA: 0x24,
  SET_MACRO: 0x25,
  SET_FN_KEY: 0x26,
  SET_MUSIC_DATA_USB: 0x32,
  GET_ALL_LIGHTS_RGB: 0x33,
  SET_MUSIC_DATA: 0x35,
  GET_ALL_LIGHTS_RGB_24G: 0x37,
  GET_ALL_LIGHTS_RGB_24G_64: 0x3b,
  SET_MUSIC_DATA_24G_64: 0x3c,
  SET_LED_DATA: 0x42,
  SET_PROFILE: 0x90,
} as const

export type CommandId = (typeof Cmd)[keyof typeof Cmd]

const ALLOWED_COMMANDS: ReadonlySet<number> = new Set(Object.values(Cmd))

/** 정의된 명령만 장치로 보낼 수 있다. 알 수 없는 명령이 펌웨어를 망가뜨리는 것을 막는 안전장치다. */
export function isAllowedCommand(cmd: number): boolean {
  return ALLOWED_COMMANDS.has(cmd)
}

export const FactoryResetType = {
  KEYS: 1,
  LIGHTING: 2,
  MACROS: 4,
  ALL: 255,
} as const
