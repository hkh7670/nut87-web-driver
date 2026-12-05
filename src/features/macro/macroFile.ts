import { z } from 'zod'
import { KEYCODES } from '../../config/keycodes.ts'
import type { MacroAction } from '../../hid/codecs/macro.ts'
import type { Language } from '../../i18n/index.ts'
import { DELAY_LIMITS, type EditableMacro } from './macroLogic.ts'

/** 공식 actionType: 3 = 키보드, 1·2 = 마우스 */
const KEY_ACTION_TYPE = 3
const MOUSE_ACTION_TYPE = 1

const KEY_LABELS = new Map([...KEYCODES.basic, ...KEYCODES.extend].map((item) => [item.value, item.label]))
const MOUSE_LABELS = new Map(
  KEYCODES.special.filter((item) => item.page === 'MOUSE' && (item.param1 ?? 1) === 1).map((item) => [item.value, item.label]),
)

export function actionLabel(action: MacroAction, language: Language): string {
  const label = (action.kind === 'key' ? KEY_LABELS : MOUSE_LABELS).get(action.code)
  return label?.[language] ?? `0x${action.code.toString(16).toUpperCase()}`
}

const fileActionSchema = z.object({
  name: z.string(),
  value: z.number().int().min(0).max(0xff),
  isPress: z.boolean(),
  delay: z.number().int().min(0).max(DELAY_LIMITS.max),
  actionType: z.number().int().min(1).max(KEY_ACTION_TYPE),
})

/** 공식 매크로 내보내기 파일 형식 */
const macroFileSchema = z.object({
  timestamp: z.number(),
  id: z.number().int(),
  name: z.string().min(1),
  actions: z.array(fileActionSchema),
})

export interface ImportedMacro {
  name: string
  actions: MacroAction[]
}

/** 공식 형식 매크로 파일을 읽는다. 형식이 맞지 않으면 예외를 던진다. */
export function parseMacroFile(text: string): ImportedMacro {
  const file = macroFileSchema.parse(JSON.parse(text))
  return {
    name: file.name,
    actions: file.actions.map((action) => ({
      kind: action.actionType === KEY_ACTION_TYPE ? 'key' : 'mouse',
      code: action.value,
      isPress: action.isPress,
      delay: action.delay,
    })),
  }
}

export function toMacroFile(macro: EditableMacro, language: Language): z.infer<typeof macroFileSchema> {
  return {
    timestamp: Date.now(),
    id: macro.macroId,
    name: macro.name,
    actions: macro.actions.map((action) => ({
      name: actionLabel(action, language),
      value: action.code,
      isPress: action.isPress,
      delay: action.delay,
      actionType: action.kind === 'key' ? KEY_ACTION_TYPE : MOUSE_ACTION_TYPE,
    })),
  }
}
