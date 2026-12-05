/**
 * NUT87 장치 정의. 키 value(0~127)는 키맵·LED 슬롯 번호다.
 * 좌표는 1u(키 하나) 단위이며 표준 TKL 배열을 따른다.
 */
export const NUT87_VENDOR_ID = 0x0c45

export type ConnectionType = 'usb' | '2.4g'

export interface DeviceModel {
  productId: number
  productName: string
  connection: ConnectionType
}

export const NUT87_MODELS: readonly DeviceModel[] = [
  { productId: 0x880c, productName: 'NUT87', connection: 'usb' },
  { productId: 0xfef9, productName: 'NUT87 2.4G', connection: '2.4g' },
]

/** 제어 인터페이스로 인정하는 vendor usagePage */
export const CONTROL_USAGE_PAGES: readonly number[] = [0xff68, 0xff80, 0xff60, 0xff00, 0xff01, 0xff1b]
/** 유선 GIF 업로드용 보조 인터페이스 */
export const BULK_USAGE_PAGE = 0xff67

export interface KeyDef {
  /** 키맵/LED 슬롯 번호 */
  value: number
  label: string
  /** 기본 HID usage */
  hid: number
  /** KeyboardEvent.code (Fn은 null) */
  code: string | null
  x: number
  y: number
  w: number
}

type RowSpec = [x: number, value: number, label: string, hid: number, code: string | null, w?: number][]

const ROW_Y = [0, 1.25, 2.25, 3.25, 4.25, 5.25]

const ROWS: RowSpec[] = [
  [
    [0, 0, 'Esc', 41, 'Escape'],
    [2, 1, 'F1', 58, 'F1'],
    [3, 2, 'F2', 59, 'F2'],
    [4, 3, 'F3', 60, 'F3'],
    [5, 4, 'F4', 61, 'F4'],
    [6.5, 5, 'F5', 62, 'F5'],
    [7.5, 6, 'F6', 63, 'F6'],
    [8.5, 7, 'F7', 64, 'F7'],
    [9.5, 8, 'F8', 65, 'F8'],
    [11, 9, 'F9', 66, 'F9'],
    [12, 10, 'F10', 67, 'F10'],
    [13, 11, 'F11', 68, 'F11'],
    [14, 12, 'F12', 69, 'F12'],
    [15.25, 99, 'Print', 70, 'PrintScreen'],
    [16.25, 100, 'Scroll', 71, 'ScrollLock'],
    [17.25, 102, 'Pause', 72, 'Pause'],
  ],
  [
    [0, 16, '` ~', 53, 'Backquote'],
    [1, 17, '1 !', 30, 'Digit1'],
    [2, 18, '2 @', 31, 'Digit2'],
    [3, 19, '3 #', 32, 'Digit3'],
    [4, 20, '4 $', 33, 'Digit4'],
    [5, 21, '5 %', 34, 'Digit5'],
    [6, 22, '6 ^', 35, 'Digit6'],
    [7, 23, '7 &', 36, 'Digit7'],
    [8, 24, '8 *', 37, 'Digit8'],
    [9, 25, '9 (', 38, 'Digit9'],
    [10, 26, '0 )', 39, 'Digit0'],
    [11, 27, '- _', 45, 'Minus'],
    [12, 28, '= +', 46, 'Equal'],
    [13, 92, 'Backspace', 42, 'Backspace', 2],
    [15.25, 103, 'Ins', 73, 'Insert'],
    [16.25, 104, 'Home', 74, 'Home'],
    [17.25, 105, 'PgUp', 75, 'PageUp'],
  ],
  [
    [0, 32, 'Tab', 43, 'Tab', 1.5],
    [1.5, 33, 'Q', 20, 'KeyQ'],
    [2.5, 34, 'W', 26, 'KeyW'],
    [3.5, 35, 'E', 8, 'KeyE'],
    [4.5, 36, 'R', 21, 'KeyR'],
    [5.5, 37, 'T', 23, 'KeyT'],
    [6.5, 38, 'Y', 28, 'KeyY'],
    [7.5, 39, 'U', 24, 'KeyU'],
    [8.5, 40, 'I', 12, 'KeyI'],
    [9.5, 41, 'O', 18, 'KeyO'],
    [10.5, 42, 'P', 19, 'KeyP'],
    [11.5, 43, '[ {', 47, 'BracketLeft'],
    [12.5, 44, '] }', 48, 'BracketRight'],
    [13.5, 60, '\\ |', 49, 'Backslash', 1.5],
    [15.25, 106, 'Del', 76, 'Delete'],
    [16.25, 107, 'End', 77, 'End'],
    [17.25, 108, 'PgDn', 78, 'PageDown'],
  ],
  [
    [0, 48, 'Caps', 57, 'CapsLock', 1.75],
    [1.75, 49, 'A', 4, 'KeyA'],
    [2.75, 50, 'S', 22, 'KeyS'],
    [3.75, 51, 'D', 7, 'KeyD'],
    [4.75, 52, 'F', 9, 'KeyF'],
    [5.75, 53, 'G', 10, 'KeyG'],
    [6.75, 54, 'H', 11, 'KeyH'],
    [7.75, 55, 'J', 13, 'KeyJ'],
    [8.75, 56, 'K', 14, 'KeyK'],
    [9.75, 57, 'L', 15, 'KeyL'],
    [10.75, 58, '; :', 51, 'Semicolon'],
    [11.75, 59, '\' "', 52, 'Quote'],
    [12.75, 76, 'Enter', 40, 'Enter', 2.25],
  ],
  [
    [0, 64, 'L-Shift', 225, 'ShiftLeft', 2.25],
    [2.25, 65, 'Z', 29, 'KeyZ'],
    [3.25, 66, 'X', 27, 'KeyX'],
    [4.25, 67, 'C', 6, 'KeyC'],
    [5.25, 68, 'V', 25, 'KeyV'],
    [6.25, 69, 'B', 5, 'KeyB'],
    [7.25, 70, 'N', 17, 'KeyN'],
    [8.25, 71, 'M', 16, 'KeyM'],
    [9.25, 72, ', <', 54, 'Comma'],
    [10.25, 73, '. >', 55, 'Period'],
    [11.25, 74, '/ ?', 56, 'Slash'],
    [12.25, 75, 'R-Shift', 229, 'ShiftRight', 2.75],
    [16.25, 90, '↑', 82, 'ArrowUp'],
  ],
  [
    [0, 80, 'L-Ctrl', 224, 'ControlLeft', 1.25],
    [1.25, 81, 'L-Win', 227, 'MetaLeft', 1.25],
    [2.5, 82, 'L-Alt', 226, 'AltLeft', 1.25],
    [3.75, 83, 'Space', 44, 'Space', 6.25],
    [10, 84, 'R-Alt', 230, 'AltRight', 1.25],
    [11.25, 85, 'Fn', 175, null, 1.25],
    [12.5, 86, 'Menu', 101, 'ContextMenu', 1.25],
    [13.75, 87, 'R-Ctrl', 228, 'ControlRight', 1.25],
    [15.25, 88, '←', 80, 'ArrowLeft'],
    [16.25, 89, '↓', 81, 'ArrowDown'],
    [17.25, 91, '→', 79, 'ArrowRight'],
  ],
]

export const NUT87_KEYS: readonly KeyDef[] = ROWS.flatMap((row, rowIndex) =>
  row.map(([x, value, label, hid, code, w = 1]) => ({ value, label, hid, code, x, y: ROW_Y[rowIndex], w })),
)

export const NUT87_LAYOUT_SIZE = { width: 18.25, height: 6.25 }

export const FN_KEY_VALUE = 85
export const FN_HID = 175

export const NUT87_FEATURES = {
  /** Fn 레이어에서 F1~F12는 바꿀 수 없다 */
  fnDisabledKeyValues: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  brightness: { min: 1, max: 6 },
  speed: { min: 1, max: 6 },
  reportRates: [1000, 4000, 8000],
  keyDelay: { min: 1, max: 5, defaultValue: 3 },
  sleepMinutes: { min: 1, max: 30 },
  maxMacros: 100,
  maxAdvancedKeys: 40,
  gifEffectIds: ['heart_87', 'glacier_87', 'spring_87', 'jade_87', 'white_87', 'plum_87', 'orange_87'],
  /** 음악 시각화 시 키 열 위치 보정 (공식 musicConfig.keyOffset) */
  musicKeyOffsets: { 1: 1, 65: 1, 90: 2, 83: 3, 84: 3 } as Readonly<Record<number, number>>,
} as const

export function findModel(device: Pick<HIDDevice, 'vendorId' | 'productId' | 'productName'>): DeviceModel | undefined {
  if (device.vendorId !== NUT87_VENDOR_ID) return undefined
  return NUT87_MODELS.find((m) => m.productId === device.productId && m.productName === device.productName)
}
