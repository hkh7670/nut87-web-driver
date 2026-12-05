import { App, Button, Flex, InputNumber, Radio, Select, Typography } from 'antd'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { KEYCODES } from '../../config/keycodes.ts'
import type { MacroAction } from '../../hid/codecs/macro.ts'
import { usePreferencesStore } from '../../store/preferencesStore.ts'
import { ActionTable } from './ActionTable.tsx'
import {
  DEFAULT_ACTION_DELAY,
  DELAY_LIMITS,
  type EditableMacro,
  type InsertPosition,
  type IntervalSetting,
  insertActions,
  pressAndRelease,
  recordedToActions,
} from './macroLogic.ts'
import { useMacroRecorder } from './useMacroRecorder.ts'

const KEY_ITEMS = [...KEYCODES.basic, ...KEYCODES.extend].filter((item) => item.page === 'KEYBOARD')
const MOUSE_ITEMS = KEYCODES.special.filter((item) => item.page === 'MOUSE' && (item.param1 ?? 1) === 1)

type IntervalMode = IntervalSetting['mode']

interface ActionEditorProps {
  macro: EditableMacro
  onChange: (actions: readonly MacroAction[]) => void
}

export function ActionEditor({ macro, onChange }: ActionEditorProps) {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const language = usePreferencesStore((s) => s.language)
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [position, setPosition] = useState<InsertPosition>('below')
  const [intervalMode, setIntervalMode] = useState<IntervalMode>('record')
  const [fixedInterval, setFixedInterval] = useState(DEFAULT_ACTION_DELAY)
  const [insertKind, setInsertKind] = useState<MacroAction['kind']>('key')
  const [insertCode, setInsertCode] = useState<number | null>(null)
  const recorder = useMacroRecorder(() => message.warning(t('macro.unsupportedKey')))

  const setting: IntervalSetting =
    intervalMode === 'fixed' ? { mode: 'fixed', interval: fixedInterval } : { mode: intervalMode }
  const withRecorded = (events: Parameters<typeof recordedToActions>[0]) =>
    insertActions(macro.actions, selectedIndex, position, recordedToActions(events, setting))
  // 녹화 중에는 녹화한 동작을 넣을 자리에 바로 보여 준다
  const shownActions = recorder.isRecording ? withRecorded(recorder.events) : macro.actions

  const toggleRecording = () => {
    if (!recorder.isRecording) {
      recorder.start()
      return
    }
    const events = recorder.stop()
    if (events.length > 0) {
      onChange(withRecorded(events))
      setSelectedIndex(null)
    }
  }

  const insert = () => {
    if (insertCode === null) {
      message.warning(t('macro.pickKey'))
      return
    }
    onChange(insertActions(macro.actions, selectedIndex, position, pressAndRelease(insertKind, insertCode)))
  }

  const options = (insertKind === 'key' ? KEY_ITEMS : MOUSE_ITEMS).map((item) => ({
    value: item.value,
    label: item.label[language],
  }))

  return (
    <Flex vertical gap="middle">
      <Typography.Text strong>
        {t('macro.editorTitle')}: {macro.name}
      </Typography.Text>
      <Flex gap="middle" align="center" wrap>
        <Button type={recorder.isRecording ? 'default' : 'primary'} danger={recorder.isRecording} onClick={toggleRecording}>
          {recorder.isRecording ? t('macro.recordStop') : t('macro.recordStart')}
        </Button>
        <Typography.Text type={recorder.isRecording ? 'danger' : 'secondary'}>
          {recorder.isRecording ? t('macro.recording') : t('macro.recordHint')}
        </Typography.Text>
      </Flex>
      <Flex gap="small" align="center" wrap>
        <Typography.Text>{t('macro.interval')}</Typography.Text>
        <Radio.Group
          value={intervalMode}
          disabled={recorder.isRecording}
          onChange={(event) => setIntervalMode(event.target.value)}
          options={[
            { value: 'record', label: t('macro.intervalRecord') },
            { value: 'none', label: t('macro.intervalNone') },
            { value: 'fixed', label: t('macro.intervalFixed') },
          ]}
        />
        {intervalMode === 'fixed' && (
          <InputNumber
            size="small"
            min={DELAY_LIMITS.min}
            max={DELAY_LIMITS.max}
            value={fixedInterval}
            onChange={(value) => setFixedInterval(value ?? DEFAULT_ACTION_DELAY)}
            suffix={t('macro.ms')}
            aria-label={t('macro.intervalFixed')}
            disabled={recorder.isRecording}
          />
        )}
      </Flex>
      <Flex gap="small" align="center" wrap>
        <Radio.Group
          size="small"
          optionType="button"
          value={insertKind}
          onChange={(event) => {
            setInsertKind(event.target.value)
            setInsertCode(null)
          }}
          options={[
            { value: 'key', label: t('macro.insertKey') },
            { value: 'mouse', label: t('macro.insertMouse') },
          ]}
        />
        <Select
          size="small"
          showSearch={{ optionFilterProp: 'label' }}
          style={{ width: 200 }}
          placeholder={t('macro.pickKey')}
          aria-label={t('macro.pickKey')}
          value={insertCode}
          onChange={setInsertCode}
          options={options}
        />
        <Select
          size="small"
          style={{ width: 170 }}
          value={position}
          onChange={setPosition}
          aria-label={t('macro.insertPosition')}
          options={[
            { value: 'above', label: t('macro.insertAbove') },
            { value: 'below', label: t('macro.insertBelow') },
          ]}
        />
        <Button size="small" onClick={insert} disabled={recorder.isRecording}>
          {t('macro.insert')}
        </Button>
      </Flex>
      <ActionTable
        actions={shownActions}
        selectedIndex={recorder.isRecording ? null : selectedIndex}
        isLocked={recorder.isRecording}
        onSelect={setSelectedIndex}
        onChange={onChange}
      />
    </Flex>
  )
}
