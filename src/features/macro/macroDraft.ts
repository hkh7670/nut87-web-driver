import type { MacroAction } from '../../hid/codecs/macro.ts'
import { defaultMacroName, type EditableMacro, nextFreeMacroId } from './macroLogic.ts'

/** 저장 전까지 화면에서만 바뀌는 매크로 목록 */
export interface MacroDraft {
  macros: readonly EditableMacro[]
  selectedId: number | null
  isDirty: boolean
}

export type MacroDraftAction =
  | { type: 'select'; macroId: number }
  | { type: 'create' }
  | { type: 'copy'; suffix: string }
  | { type: 'add'; name: string; actions: readonly MacroAction[] }
  | { type: 'delete'; macroId: number }
  | { type: 'rename'; macroId: number; name: string }
  | { type: 'setActions'; macroId: number; actions: readonly MacroAction[] }
  | { type: 'saved' }

export function createDraft(macros: readonly EditableMacro[]): MacroDraft {
  return { macros, selectedId: macros[0]?.macroId ?? null, isDirty: false }
}

/** 새 매크로를 빈 ID에 넣는다. 100개가 차 있으면 그대로 둔다. */
function withNewMacro(draft: MacroDraft, name: (macroId: number) => string, actions: readonly MacroAction[]): MacroDraft {
  const macroId = nextFreeMacroId(draft.macros)
  if (macroId === null) return draft
  const macros = [...draft.macros, { macroId, name: name(macroId), actions }].sort((a, b) => a.macroId - b.macroId)
  return { macros, selectedId: macroId, isDirty: true }
}

const updateMacro = (draft: MacroDraft, macroId: number, patch: Partial<EditableMacro>): MacroDraft => ({
  ...draft,
  macros: draft.macros.map((m) => (m.macroId === macroId ? { ...m, ...patch } : m)),
  isDirty: true,
})

export function macroDraftReducer(draft: MacroDraft, action: MacroDraftAction): MacroDraft {
  switch (action.type) {
    case 'select':
      return { ...draft, selectedId: action.macroId }
    case 'create':
      return withNewMacro(draft, defaultMacroName, [])
    case 'copy': {
      const source = draft.macros.find((m) => m.macroId === draft.selectedId)
      return source ? withNewMacro(draft, () => `${source.name}${action.suffix}`, source.actions) : draft
    }
    case 'add':
      return withNewMacro(draft, () => action.name, action.actions)
    case 'delete': {
      const macros = draft.macros.filter((m) => m.macroId !== action.macroId)
      return { macros, selectedId: macros[0]?.macroId ?? null, isDirty: true }
    }
    case 'rename':
      return updateMacro(draft, action.macroId, { name: action.name })
    case 'setActions':
      return updateMacro(draft, action.macroId, { actions: action.actions })
    case 'saved':
      return { ...draft, isDirty: false }
  }
}
