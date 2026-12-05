import { Button, Flex, InputNumber, Popconfirm, Table } from 'antd'
import { useTranslation } from 'react-i18next'
import type { MacroAction } from '../../hid/codecs/macro.ts'
import { usePreferencesStore } from '../../store/preferencesStore.ts'
import { actionLabel } from './macroFile.ts'
import { DELAY_LIMITS, moveAction, removeAction } from './macroLogic.ts'

interface ActionTableProps {
  actions: readonly MacroAction[]
  selectedIndex: number | null
  /** 녹화 중에는 편집할 수 없다 */
  isLocked: boolean
  onSelect: (index: number | null) => void
  onChange: (actions: readonly MacroAction[]) => void
}

interface Row {
  index: number
  action: MacroAction
}

export function ActionTable({ actions, selectedIndex, isLocked, onSelect, onChange }: ActionTableProps) {
  const { t } = useTranslation()
  const language = usePreferencesStore((s) => s.language)
  const hasSelection = selectedIndex !== null && !isLocked

  const move = (offset: number) => {
    if (selectedIndex === null) return
    const next = moveAction(actions, selectedIndex, offset)
    if (next === actions) return
    onChange(next)
    onSelect(selectedIndex + offset)
  }
  const remove = () => {
    if (selectedIndex === null) return
    const next = removeAction(actions, selectedIndex)
    onChange(next)
    onSelect(next.length === 0 ? null : Math.min(selectedIndex, next.length - 1))
  }
  const setDelay = (index: number, delay: number) =>
    onChange(actions.map((action, i) => (i === index ? { ...action, delay } : action)))

  return (
    <Flex vertical gap="small">
      <Flex gap={4} wrap>
        <Button size="small" disabled={!hasSelection} onClick={() => move(-1)}>
          {t('macro.moveUp')}
        </Button>
        <Button size="small" disabled={!hasSelection} onClick={() => move(1)}>
          {t('macro.moveDown')}
        </Button>
        <Button size="small" disabled={!hasSelection} onClick={remove}>
          {t('macro.deleteAction')}
        </Button>
        <Popconfirm title={t('macro.clearActions')} onConfirm={() => (onChange([]), onSelect(null))} disabled={isLocked || actions.length === 0}>
          <Button size="small" danger disabled={isLocked || actions.length === 0}>
            {t('macro.clearActions')}
          </Button>
        </Popconfirm>
      </Flex>
      <Table<Row>
        size="small"
        pagination={false}
        scroll={{ y: 320 }}
        rowKey="index"
        locale={{ emptyText: t('macro.noActions') }}
        dataSource={actions.map((action, index) => ({ index, action }))}
        rowClassName={(row) => (row.index === selectedIndex ? 'macro-action-row-selected' : '')}
        onRow={(row) => ({
          onClick: () => !isLocked && onSelect(row.index === selectedIndex ? null : row.index),
          'aria-selected': row.index === selectedIndex,
        })}
        columns={[
          { title: '#', width: 48, render: (_, row) => row.index + 1 },
          { title: t('macro.columnKey'), render: (_, row) => actionLabel(row.action, language) },
          {
            title: t('macro.columnAction'),
            width: 90,
            render: (_, row) => (row.action.isPress ? t('macro.press') : t('macro.release')),
          },
          {
            title: t('macro.columnDelay'),
            width: 130,
            render: (_, row) => (
              <InputNumber
                size="small"
                min={0}
                max={DELAY_LIMITS.max}
                value={row.action.delay}
                disabled={isLocked}
                aria-label={`${t('macro.columnDelay')} ${row.index + 1}`}
                onClick={(event) => event.stopPropagation()}
                onChange={(value) => value !== null && setDelay(row.index, value)}
              />
            ),
          },
        ]}
      />
    </Flex>
  )
}
