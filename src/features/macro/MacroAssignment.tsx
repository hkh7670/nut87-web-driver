import { Alert, App, Flex, InputNumber, Modal, Radio, Segmented, Select, Typography } from 'antd'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { KeyboardView } from '../../components/KeyboardView.tsx'
import { EMPTY_SELECTION } from '../../components/keySelection.ts'
import type { KeyDef } from '../../config/nut87.ts'
import type { KeySlot } from '../../hid/codecs/keymap.ts'
import type { KeymapLayer } from '../../hid/nut87Client.ts'
import { errorMessage } from '../../lib/download.ts'
import { useDeviceStore } from '../../store/deviceStore.ts'
import { usePreferencesStore } from '../../store/preferencesStore.ts'
import { assignToKeys, describeSlot, isEditable, resetKeys } from '../customKeys/keyAssign.ts'
import type { EditableMacro } from './macroLogic.ts'

/** 공식 실행 방식 값: 0 = 한 번, 2 = 다시 누르면 멈춤, 1 = 정한 횟수 반복 */
const MODES = { routine: 0, repeat: 1, toggle: 2 } as const
const REPEAT_LIMITS = { min: 1, max: 255 } as const

interface MacroAssignmentProps {
  /** 키보드에 저장된 매크로만 지정할 수 있다 */
  savedMacros: readonly EditableMacro[]
  hasUnsavedChanges: boolean
}

interface Choice {
  macroId: number | null
  mode: number
  repeat: number
}

export function MacroAssignment({ savedMacros, hasUnsavedChanges }: MacroAssignmentProps) {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const language = usePreferencesStore((s) => s.language)
  const snapshot = useDeviceStore((s) => s.snapshot)
  const saveKeymap = useDeviceStore((s) => s.saveKeymap)
  const [layer, setLayer] = useState<KeymapLayer>('base')
  const [editingKey, setEditingKey] = useState<KeyDef | null>(null)
  const [choice, setChoice] = useState<Choice>({ macroId: null, mode: MODES.routine, repeat: REPEAT_LIMITS.min })
  const [isSaving, setIsSaving] = useState(false)
  if (!snapshot) return null

  const slots = layer === 'base' ? snapshot.keymap : snapshot.fnKeymap
  const macroNames = Object.fromEntries(savedMacros.map((m) => [m.macroId, m.name]))
  const labelOf = (slot: KeySlot, key: KeyDef) => describeSlot(slot, key, language, macroNames).label
  const editingSlot = editingKey ? slots[editingKey.value] : null

  const open = (key: KeyDef) => {
    const slot = slots[key.value]
    setChoice(
      slot?.page === 'MACRO'
        ? { macroId: slot.macroId, mode: slot.mode, repeat: Math.max(slot.repeat, REPEAT_LIMITS.min) }
        : { macroId: savedMacros[0]?.macroId ?? null, mode: MODES.routine, repeat: REPEAT_LIMITS.min },
    )
    setEditingKey(key)
  }

  const write = async (next: KeySlot[]) => {
    setIsSaving(true)
    try {
      await saveKeymap(layer, next)
      message.success(t('macro.assigned'))
      setEditingKey(null)
    } catch (error) {
      message.error(t('errors.writeFailed', { message: errorMessage(error) }))
    } finally {
      setIsSaving(false)
    }
  }

  const assign = () => {
    if (!editingKey || choice.macroId === null) return
    const repeat = choice.mode === MODES.repeat ? choice.repeat : 0
    void write(assignToKeys(slots, [editingKey.value], { page: 'MACRO', macroId: choice.macroId, mode: choice.mode, repeat }))
  }

  return (
    <Flex vertical gap="middle">
      <Typography.Text type="secondary">{t('macro.assignHint')}</Typography.Text>
      {hasUnsavedChanges && <Alert type="info" showIcon title={t('macro.saveFirst')} />}
      <Segmented<KeymapLayer>
        value={layer}
        onChange={setLayer}
        options={[
          { value: 'base', label: t('customKeys.baseLayer') },
          { value: 'fn', label: t('customKeys.fnLayer') },
        ]}
      />
      <KeyboardView
        ariaLabel={t('macro.assignTitle')}
        selected={EMPTY_SELECTION}
        renderLabel={(key) => labelOf(slots[key.value], key)}
        getTitle={(key) => labelOf(slots[key.value], key)}
        isMarked={(key) => slots[key.value]?.page === 'MACRO'}
        isDisabled={(key) => !isEditable(layer, key.value)}
        onKeyClick={open}
      />
      <Modal
        open={editingKey !== null}
        title={editingKey && t('macro.assignModal', { key: editingKey.label })}
        okText={t('macro.assign')}
        onOk={assign}
        okButtonProps={{ disabled: choice.macroId === null, loading: isSaving }}
        onCancel={() => setEditingKey(null)}
        footer={(_, { OkBtn, CancelBtn }) => (
          <Flex justify="space-between">
            <span>
              {editingSlot?.page === 'MACRO' && editingKey && (
                <a role="button" onClick={() => void write(resetKeys(slots, [editingKey.value]))}>
                  {t('macro.unassign')}
                </a>
              )}
            </span>
            <Flex gap="small">
              <CancelBtn />
              <OkBtn />
            </Flex>
          </Flex>
        )}
        destroyOnHidden
      >
        {savedMacros.length === 0 ? (
          <Typography.Text type="secondary">{t('macro.noSavedMacros')}</Typography.Text>
        ) : (
          <Flex vertical gap="middle">
            <label>
              <Typography.Text>{t('macro.assignMacro')}</Typography.Text>
              <Select
                style={{ width: '100%' }}
                value={choice.macroId}
                onChange={(macroId) => setChoice({ ...choice, macroId })}
                options={savedMacros.map((m) => ({ value: m.macroId, label: m.name }))}
                aria-label={t('macro.assignMacro')}
              />
            </label>
            <Flex vertical gap={4}>
              <Typography.Text>{t('macro.assignMode')}</Typography.Text>
              <Radio.Group
                value={choice.mode}
                onChange={(event) => setChoice({ ...choice, mode: event.target.value })}
                options={[
                  { value: MODES.routine, label: t('macro.modeRoutine') },
                  { value: MODES.toggle, label: t('macro.modeToggle') },
                  { value: MODES.repeat, label: t('macro.modeRepeat') },
                ]}
              />
            </Flex>
            {choice.mode === MODES.repeat && (
              <InputNumber
                min={REPEAT_LIMITS.min}
                max={REPEAT_LIMITS.max}
                value={choice.repeat}
                onChange={(repeat) => setChoice({ ...choice, repeat: repeat ?? REPEAT_LIMITS.min })}
                aria-label={t('macro.repeatCount')}
                prefix={t('macro.repeatCount')}
              />
            )}
          </Flex>
        )}
      </Modal>
    </Flex>
  )
}
