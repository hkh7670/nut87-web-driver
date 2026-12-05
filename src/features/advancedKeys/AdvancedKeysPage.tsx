import { App, Button, Card, Flex, Modal, Tag, Typography } from 'antd'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { KeyboardView } from '../../components/KeyboardView.tsx'
import { EMPTY_SELECTION } from '../../components/keySelection.ts'
import { NUT87_KEYS, type KeyDef } from '../../config/nut87.ts'
import type { KeySlot } from '../../hid/codecs/keymap.ts'
import { errorMessage } from '../../lib/download.ts'
import { useDeviceStore } from '../../store/deviceStore.ts'
import { usePreferencesStore } from '../../store/preferencesStore.ts'
import { resetKeys } from '../customKeys/keyAssign.ts'
import { AdvancedEditor } from './AdvancedEditor.tsx'
import { formAction, initialForm, type AdvancedForm } from './advancedForm.ts'
import {
  ADVANCED_LIMIT,
  assignAdvanced,
  assignSocd,
  canBindAdvanced,
  countAdvanced,
  isAdvanced,
} from './advancedLogic.ts'

/** 공식과 같이 고급 키는 기본 레이어에만 지정한다 */
export function AdvancedKeysPage() {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const language = usePreferencesStore((s) => s.language)
  const slots = useDeviceStore((s) => s.snapshot?.keymap)
  const saveKeymap = useDeviceStore((s) => s.saveKeymap)
  const [editingKey, setEditingKey] = useState<KeyDef | null>(null)
  const [form, setForm] = useState<AdvancedForm | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  if (!slots) return null

  const used = countAdvanced(slots)
  const bound = NUT87_KEYS.filter((key) => isAdvanced(slots[key.value]))

  const open = (key: KeyDef) => {
    setEditingKey(key)
    setForm(initialForm(slots, key))
  }
  const close = () => {
    setEditingKey(null)
    setForm(null)
  }

  const write = async (next: KeySlot[]) => {
    if (countAdvanced(next) > ADVANCED_LIMIT) {
      message.error(t('advancedKeys.limitReached', { limit: ADVANCED_LIMIT }))
      return
    }
    setIsSaving(true)
    try {
      await saveKeymap('base', next)
      message.success(t('advancedKeys.saved'))
      close()
    } catch (error) {
      message.error(t('errors.writeFailed', { message: errorMessage(error) }))
    } finally {
      setIsSaving(false)
    }
  }

  const nextSlots = (): KeySlot[] | null => {
    if (!editingKey || !form) return null
    if (form.kind === 'SOCD') {
      const partner = NUT87_KEYS.find((k) => k.value === form.socdPartner)
      return partner ? assignSocd(slots, editingKey, partner, form.socdMode) : null
    }
    const action = formAction(form)
    return action ? assignAdvanced(slots, editingKey, action) : null
  }
  const pending = nextSlots()

  return (
    <Flex vertical gap="large">
      <Card
        title={t('advancedKeys.title')}
        extra={
          <Tag color={used >= ADVANCED_LIMIT ? 'red' : undefined}>
            {t('advancedKeys.usage', { used, limit: ADVANCED_LIMIT })}
          </Tag>
        }
      >
        <Flex vertical gap="middle">
          <Typography.Text type="secondary">{t('advancedKeys.hint')}</Typography.Text>
          <KeyboardView
            ariaLabel={t('advancedKeys.keyboard')}
            selected={EMPTY_SELECTION}
            renderLabel={(key) => labelOf(slots[key.value], key)}
            getTitle={(key) =>
              isAdvanced(slots[key.value])
                ? `${key.label} · ${labelOf(slots[key.value], key)}`
                : key.label
            }
            isMarked={(key) => isAdvanced(slots[key.value])}
            isDisabled={(key) => !canBindAdvanced(key)}
            onKeyClick={open}
          />
        </Flex>
      </Card>
      <Card title={t('advancedKeys.boundTitle')}>
        {bound.length === 0 ? (
          <Typography.Text type="secondary">{t('advancedKeys.noneBound')}</Typography.Text>
        ) : (
          <Flex wrap gap="small">
            {bound.map((key) => (
              <Button key={key.value} onClick={() => open(key)}>
                {key.label} · {t(`advancedKeys.kinds.${slots[key.value]!.page as 'SOCD'}`)}
              </Button>
            ))}
          </Flex>
        )}
      </Card>
      <Modal
        open={editingKey !== null}
        title={editingKey && t('advancedKeys.editTitle', { key: editingKey.label })}
        okText={t('advancedKeys.save')}
        onOk={() => pending && void write(pending)}
        okButtonProps={{ disabled: pending === null, loading: isSaving }}
        onCancel={close}
        footer={(_, { OkBtn, CancelBtn }) => (
          <Flex justify="space-between">
            <span>
              {editingKey && isAdvanced(slots[editingKey.value]) && (
                <a role="button" onClick={() => void write(resetKeys(slots, [editingKey.value]))}>
                  {t('advancedKeys.remove')}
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
        {editingKey && form && (
          <AdvancedEditor
            editingKey={editingKey}
            form={form}
            language={language}
            onChange={setForm}
          />
        )}
      </Modal>
    </Flex>
  )
}

function labelOf(slot: KeySlot, key: KeyDef): string {
  return isAdvanced(slot) ? slot.page : key.label
}
