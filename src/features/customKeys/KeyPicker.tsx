import { Button, Empty, Flex, Tabs } from 'antd'
import { useTranslation } from 'react-i18next'
import { KEYCODES, type KeycodeItem, type KeycodeTab } from '../../config/keycodes.ts'
import type { Language } from '../../i18n/index.ts'

interface KeyPickerProps {
  language: Language
  functions: readonly KeycodeItem[]
  disabled: boolean
  onPick: (item: KeycodeItem) => void
}

/** 공식 키 설정 화면의 문자 탭 (기본/확장/특수/기능) */
export function KeyPicker({ language, functions, disabled, onPick }: KeyPickerProps) {
  const { t } = useTranslation()
  const lists: Record<KeycodeTab, readonly KeycodeItem[]> = {
    basic: KEYCODES.basic,
    extend: KEYCODES.extend,
    special: KEYCODES.special,
    func: functions,
  }

  const renderList = (items: readonly KeycodeItem[]) =>
    items.length === 0 ? (
      <Empty description={t('customKeys.noFunctions')} />
    ) : (
      <Flex wrap gap={6}>
        {items.map((item) => (
          <Button
            key={`${item.page}-${item.param1 ?? 0}-${item.value}`}
            size="small"
            disabled={disabled}
            onClick={() => onPick(item)}
          >
            {item.label[language]}
          </Button>
        ))}
      </Flex>
    )

  return (
    <Tabs
      items={(Object.keys(lists) as KeycodeTab[]).map((tab) => ({
        key: tab,
        label: t(`customKeys.tabs.${tab}`),
        children: renderList(lists[tab]),
      }))}
    />
  )
}
