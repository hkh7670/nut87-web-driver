import type { KeyDef } from '../../config/nut87.ts'
import type { KeyAction, KeySlot } from '../../hid/codecs/keymap.ts'
import { DEFAULT_SOCD_MODE, MT_TIME, findSocdPartner, mtTimeTens, type AdvancedKind } from './advancedLogic.ts'

/** 편집 중인 값. 종류를 바꿔도 다른 종류의 입력값은 남겨 둔다. */
export interface AdvancedForm {
  kind: AdvancedKind
  socdPartner: number | null
  socdMode: number
  mtHold: number | null
  mtTap: number | null
  mtTimeMs: number
  tglCode: number | null
  cbModifier1: number | null
  cbModifier2: number | null
  cbCode: number | null
}

/** 키에 이미 지정된 고급 키가 있으면 그 값으로, 없으면 공식 기본값으로 채운다 */
export function initialForm(slots: readonly KeySlot[], key: KeyDef): AdvancedForm {
  const slot = slots[key.value]
  const base: AdvancedForm = {
    kind: 'SOCD',
    socdPartner: null,
    socdMode: DEFAULT_SOCD_MODE,
    mtHold: key.hid,
    mtTap: null,
    mtTimeMs: MT_TIME.default,
    tglCode: key.hid,
    cbModifier1: null,
    cbModifier2: null,
    cbCode: null,
  }
  switch (slot?.page) {
    case 'SOCD':
      return { ...base, socdPartner: findSocdPartner(slots, key)?.value ?? null, socdMode: slot.mode }
    case 'MT':
      return { ...base, kind: 'MT', mtHold: slot.holdCode, mtTap: slot.tapCode, mtTimeMs: (slot.timeTens || 40) * 10 }
    case 'TGL':
      return { ...base, kind: 'TGL', tglCode: slot.code }
    case 'CB':
      return {
        ...base,
        kind: 'CB',
        cbModifier1: slot.modifier1 || null,
        cbModifier2: slot.modifier2 || null,
        cbCode: slot.code,
      }
    default:
      return base
  }
}

/** 완성된 입력이면 지정할 동작을, 아니면 null을 돌려준다 (SOCD는 짝 키를 따로 쓴다) */
export function formAction(form: AdvancedForm): KeyAction | null {
  switch (form.kind) {
    case 'SOCD':
      return null
    case 'MT':
      return form.mtHold !== null && form.mtTap !== null
        ? { page: 'MT', holdCode: form.mtHold, tapCode: form.mtTap, timeTens: mtTimeTens(form.mtTimeMs) }
        : null
    case 'TGL':
      return form.tglCode !== null ? { page: 'TGL', code: form.tglCode } : null
    case 'CB':
      return form.cbCode !== null && (form.cbModifier1 !== null || form.cbModifier2 !== null)
        ? { page: 'CB', modifier1: form.cbModifier1 ?? 0, modifier2: form.cbModifier2 ?? 0, code: form.cbCode }
        : null
  }
}
