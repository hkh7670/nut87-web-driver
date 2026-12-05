import data from './data/keycodes.json'

export type KeycodePage = 'KEYBOARD' | 'MOUSE' | 'CONSUMER_KEY' | 'FUNC' | 'FUNC_V2'
export type KeycodeTab = 'basic' | 'extend' | 'special' | 'func'

export interface LocalizedLabel {
  ko: string
  en: string
}

/** 공식 키 목록 항목 (공식 번들에서 정적으로 추출, 실행하지 않음) */
export interface KeycodeItem {
  value: number
  page: KeycodePage
  label: LocalizedLabel
  /** MOUSE: 1 = 버튼, 3 = 휠 */
  param1?: number
  /** FUNC_V2: 2 = 첫째 ID, 1 = 둘째 ID 자리 */
  keyType?: number
}

interface KeycodeTables {
  basic: KeycodeItem[]
  extend: KeycodeItem[]
  special: KeycodeItem[]
  func: KeycodeItem[]
  funcV2: KeycodeItem[]
}

export const KEYCODES = data as KeycodeTables
