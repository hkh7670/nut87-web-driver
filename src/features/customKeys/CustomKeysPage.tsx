import { App, Button, Card, Dropdown, Popconfirm, Segmented, Space, Typography } from 'antd'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { KeyboardView } from '../../components/KeyboardView.tsx'
import { EMPTY_SELECTION, nextSelection } from '../../components/keySelection.ts'
import type { KeycodeItem } from '../../config/keycodes.ts'
import { NUT87_KEYS, type KeyDef } from '../../config/nut87.ts'
import type { KeySlot } from '../../hid/codecs/keymap.ts'
import type { KeymapLayer } from '../../hid/nut87Client.ts'
import { errorMessage } from '../../lib/download.ts'
import { useDeviceStore } from '../../store/deviceStore.ts'
import { useMacroNamesStore } from '../../store/macroNamesStore.ts'
import { usePreferencesStore } from '../../store/preferencesStore.ts'
import { KeyPicker } from './KeyPicker.tsx'
import {
  assignToKeys,
  describeSlot,
  functionItems,
  isEditable,
  keycodeToAction,
  resetKeys,
  resetLayer,
} from './keyAssign.ts'

export function CustomKeysPage() {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const language = usePreferencesStore((s) => s.language)
  const snapshot = useDeviceStore((s) => s.snapshot)
  const macroNames = useMacroNamesStore((s) => s.names)
  const saveKeymap = useDeviceStore((s) => s.saveKeymap)
  const [layer, setLayer] = useState<KeymapLayer>('base')
  const [selected, setSelected] = useState<ReadonlySet<number>>(EMPTY_SELECTION)
  const [isSaving, setIsSaving] = useState(false)

  if (!snapshot) return null
  const slots = layer === 'base' ? snapshot.keymap : snapshot.fnKeymap
  const functions = functionItems(snapshot.deviceInfo.frameVersion, snapshot.functionIds)
  const editableKeys = NUT87_KEYS.filter((key) => isEditable(layer, key.value))

  const save = async (next: KeySlot[]) => {
    setIsSaving(true)
    try {
      await saveKeymap(layer, next)
      message.success(t('customKeys.saved'))
    } catch (error) {
      message.error(t('errors.writeFailed', { message: errorMessage(error) }))
    } finally {
      setIsSaving(false)
    }
  }

  const requireSelection = (): number[] | null => {
    if (selected.size > 0) return [...selected]
    message.warning(t('customKeys.selectKeyFirst'))
    return null
  }

  const handlePick = (item: KeycodeItem) => {
    const values = requireSelection()
    if (values) void save(assignToKeys(slots, values, keycodeToAction(item)))
  }

  const handleResetSelected = () => {
    const values = requireSelection()
    if (values) void save(resetKeys(slots, values))
  }

  const handleLayerChange = (next: KeymapLayer) => {
    setLayer(next)
    setSelected(EMPTY_SELECTION)
  }

  const handleContextMenu = (key: KeyDef) => {
    if (!selected.has(key.value)) setSelected(new Set([key.value]))
  }

  return (
    <Space orientation="vertical" size="large" style={{ width: '100%' }}>
      <Card>
        <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
          <Space wrap style={{ justifyContent: 'space-between', width: '100%' }}>
            <Segmented<KeymapLayer>
              value={layer}
              onChange={handleLayerChange}
              options={[
                { value: 'base', label: t('customKeys.baseLayer') },
                { value: 'fn', label: t('customKeys.fnLayer') },
              ]}
            />
            <Space wrap>
              <Button onClick={() => setSelected(new Set(editableKeys.map((key) => key.value)))}>
                {t('customKeys.selectAll')}
              </Button>
              <Button onClick={() => setSelected(EMPTY_SELECTION)}>{t('customKeys.clearSelection')}</Button>
              <Button onClick={handleResetSelected} disabled={isSaving}>
                {t('customKeys.resetSelected')}
              </Button>
              <Popconfirm title={t('customKeys.resetLayerConfirm')} onConfirm={() => save(resetLayer(slots))}>
                <Button danger disabled={isSaving}>
                  {t('customKeys.resetLayer')}
                </Button>
              </Popconfirm>
            </Space>
          </Space>
          <Typography.Text type="secondary">
            {t('customKeys.hint')} {layer === 'fn' && t('customKeys.fnLockedHint')}
          </Typography.Text>
          <Dropdown
            trigger={['contextMenu']}
            menu={{ items: [{ key: 'reset', label: t('common.reset') }], onClick: handleResetSelected }}
          >
            <div>
              <KeyboardView
                ariaLabel={t('customKeys.keyboard')}
                selected={selected}
                renderLabel={(key) => describeSlot(slots[key.value], key, language, macroNames).label}
                getTitle={(key) => describeSlot(slots[key.value], key, language, macroNames).label}
                isMarked={(key) => describeSlot(slots[key.value], key, language, macroNames).isRemapped}
                isDisabled={(key) => !isEditable(layer, key.value)}
                onKeyClick={(key, event) => setSelected((current) => nextSelection(current, key.value, event))}
                onKeyContextMenu={handleContextMenu}
              />
            </div>
          </Dropdown>
        </Space>
      </Card>
      <Card>
        <KeyPicker language={language} functions={functions} disabled={isSaving} onPick={handlePick} />
      </Card>
    </Space>
  )
}
