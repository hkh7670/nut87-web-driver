import { App, Button, Flex, Input, Popconfirm, Typography } from 'antd'
import { type Dispatch, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NUT87_FEATURES } from '../../config/nut87.ts'
import { downloadText, errorMessage, pickFile } from '../../lib/download.ts'
import { usePreferencesStore } from '../../store/preferencesStore.ts'
import type { MacroDraft, MacroDraftAction } from './macroDraft.ts'
import { parseMacroFile, toMacroFile } from './macroFile.ts'
import './macro.css'

interface MacroListProps {
  draft: MacroDraft
  dispatch: Dispatch<MacroDraftAction>
  /** 키에 지정되어 있어 지울 수 없는 매크로 ID */
  assignedIds: ReadonlySet<number>
}

export function MacroList({ draft, dispatch, assignedIds }: MacroListProps) {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const language = usePreferencesStore((s) => s.language)
  const [renamingId, setRenamingId] = useState<number | null>(null)
  const selected = draft.macros.find((m) => m.macroId === draft.selectedId)
  const isFull = draft.macros.length >= NUT87_FEATURES.maxMacros

  const guardLimit = (run: () => void) => () => {
    if (isFull) message.warning(t('macro.limitReached', { max: NUT87_FEATURES.maxMacros }))
    else run()
  }

  const importMacro = async () => {
    const file = await pickFile('.json,application/json')
    if (!file) return
    try {
      const imported = parseMacroFile(await file.text())
      dispatch({ type: 'add', name: imported.name, actions: imported.actions })
      message.success(t('macro.imported'))
    } catch (error) {
      message.error(t('macro.importFailed', { message: errorMessage(error) }))
    }
  }

  const remove = () => {
    if (!selected) return
    if (assignedIds.has(selected.macroId)) {
      message.warning(t('macro.usedByKey'))
      return
    }
    dispatch({ type: 'delete', macroId: selected.macroId })
  }

  return (
    <Flex vertical gap="small" style={{ width: 260 }}>
      <Typography.Text strong>{t('macro.listTitle')}</Typography.Text>
      <Flex gap={4} wrap>
        <Button size="small" type="primary" onClick={guardLimit(() => dispatch({ type: 'create' }))}>
          {t('macro.create')}
        </Button>
        <Button size="small" disabled={!selected} onClick={guardLimit(() => dispatch({ type: 'copy', suffix: t('macro.copySuffix') }))}>
          {t('macro.copy')}
        </Button>
        <Button size="small" disabled={!selected} onClick={() => selected && setRenamingId(selected.macroId)}>
          {t('macro.rename')}
        </Button>
        <Popconfirm title={t('macro.deleteConfirm')} onConfirm={remove} disabled={!selected}>
          <Button size="small" danger disabled={!selected}>
            {t('macro.delete')}
          </Button>
        </Popconfirm>
        <Button size="small" onClick={guardLimit(importMacro)}>
          {t('macro.import')}
        </Button>
        <Button
          size="small"
          disabled={!selected}
          onClick={() => selected && downloadText(`${selected.name}.json`, JSON.stringify(toMacroFile(selected, language), null, 2))}
        >
          {t('macro.export')}
        </Button>
      </Flex>
      {draft.macros.length === 0 && <Typography.Text type="secondary">{t('macro.empty')}</Typography.Text>}
      <ul className="macro-list" aria-label={t('macro.listTitle')}>
        {draft.macros.map((macro) => (
          <li key={macro.macroId}>
            {renamingId === macro.macroId ? (
              <Input
                size="small"
                autoFocus
                defaultValue={macro.name}
                aria-label={t('macro.rename')}
                maxLength={30}
                onBlur={(event) => {
                  const name = event.target.value.trim()
                  if (name && name !== macro.name) dispatch({ type: 'rename', macroId: macro.macroId, name })
                  setRenamingId(null)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur()
                  if (event.key === 'Escape') setRenamingId(null)
                }}
              />
            ) : (
              <button
                type="button"
                className="macro-list-item"
                aria-pressed={macro.macroId === draft.selectedId}
                onClick={() => dispatch({ type: 'select', macroId: macro.macroId })}
                onDoubleClick={() => setRenamingId(macro.macroId)}
              >
                <span>{macro.name}</span>
                <Typography.Text type="secondary">{macro.actions.length}</Typography.Text>
              </button>
            )}
          </li>
        ))}
      </ul>
    </Flex>
  )
}
