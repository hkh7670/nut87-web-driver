import { Alert, App, Button, Card, Flex, Typography } from 'antd'
import { useReducer, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { DeviceMacro } from '../../hid/codecs/macro.ts'
import { errorMessage } from '../../lib/download.ts'
import { useDeviceStore } from '../../store/deviceStore.ts'
import { useMacroNamesStore } from '../../store/macroNamesStore.ts'
import { ActionEditor } from './ActionEditor.tsx'
import { createDraft, macroDraftReducer } from './macroDraft.ts'
import { defaultMacroName, type EditableMacro, macroBytes } from './macroLogic.ts'
import { MacroAssignment } from './MacroAssignment.tsx'
import { MacroList } from './MacroList.tsx'

const toEditable = (macros: readonly DeviceMacro[], names: Record<number, string>): EditableMacro[] =>
  macros.map((m) => ({ macroId: m.macroId, name: names[m.macroId] ?? defaultMacroName(m.macroId), actions: m.actions }))

export function MacroPage() {
  const snapshot = useDeviceStore((s) => s.snapshot)
  if (!snapshot) return null
  // 키보드의 매크로가 바뀌면(다시 연결, 백업 복원 등) 편집 중인 초안도 새로 만든다
  return <MacroWorkspace key={macroKey(snapshot.macros)} deviceMacros={snapshot.macros} />
}

/** 매크로 목록이 같은지 판단할 키 (스냅숏 객체가 새로 만들어져도 내용이 같으면 초안을 유지한다) */
const macroKey = (macros: readonly DeviceMacro[]) => JSON.stringify(macros)

function MacroWorkspace({ deviceMacros }: { deviceMacros: readonly DeviceMacro[] }) {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const snapshot = useDeviceStore((s) => s.snapshot)!
  const saveMacros = useDeviceStore((s) => s.saveMacros)
  const names = useMacroNamesStore((s) => s.names)
  const setNames = useMacroNamesStore((s) => s.setNames)
  const [draft, dispatch] = useReducer(macroDraftReducer, undefined, () => createDraft(toEditable(deviceMacros, names)))
  const [isSaving, setIsSaving] = useState(false)

  const spaceSize = snapshot.deviceInfo.macroSpaceSize
  const usedBytes = macroBytes(draft.macros)
  const isOverSpace = usedBytes > spaceSize
  const selected = draft.macros.find((m) => m.macroId === draft.selectedId)
  const assignedIds = new Set(
    [...snapshot.keymap, ...snapshot.fnKeymap].flatMap((slot) => (slot?.page === 'MACRO' ? [slot.macroId] : [])),
  )

  const save = async () => {
    if (isOverSpace) {
      message.warning(t('macro.full'))
      return
    }
    setIsSaving(true)
    try {
      // 이름을 먼저 저장해야, 쓰기 뒤 화면을 새로 만들 때 바뀐 이름이 보인다
      setNames(Object.fromEntries(draft.macros.map((m) => [m.macroId, m.name])))
      await saveMacros(draft.macros.map((m) => ({ macroId: m.macroId, actions: [...m.actions] })))
      dispatch({ type: 'saved' })
      message.success(t('macro.saved'))
    } catch (error) {
      message.error(t('errors.writeFailed', { message: errorMessage(error) }))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Flex vertical gap="large">
      <Card>
        <Flex vertical gap="middle">
          {snapshot.unreadableMacroIds.length > 0 && (
            <Alert type="warning" showIcon title={t('macro.unreadable', { count: snapshot.unreadableMacroIds.length })} />
          )}
          <Flex gap="large" wrap align="start">
            <MacroList draft={draft} dispatch={dispatch} assignedIds={assignedIds} />
            <div style={{ flex: 1, minWidth: 420 }}>
              {selected && (
                <ActionEditor
                  key={selected.macroId}
                  macro={selected}
                  onChange={(actions) => dispatch({ type: 'setActions', macroId: selected.macroId, actions })}
                />
              )}
            </div>
          </Flex>
          <Flex gap="middle" align="center" wrap>
            <Button type="primary" onClick={save} loading={isSaving} disabled={!draft.isDirty}>
              {t('macro.save')}
            </Button>
            <Typography.Text type={isOverSpace ? 'danger' : 'secondary'}>
              {t('macro.space', { used: usedBytes, total: spaceSize })}
            </Typography.Text>
            {draft.isDirty && <Typography.Text type="warning">{t('macro.unsaved')}</Typography.Text>}
          </Flex>
        </Flex>
      </Card>
      <Card title={t('macro.assignTitle')}>
        <MacroAssignment savedMacros={toEditable(deviceMacros, names)} hasUnsavedChanges={draft.isDirty} />
      </Card>
    </Flex>
  )
}
