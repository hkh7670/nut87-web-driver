import { ArrowLeftOutlined } from '@ant-design/icons'
import { Button, Card, Flex, Table, Tag, Typography } from 'antd'
import { useEffect, useReducer } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { ROUTES } from '../../app/routes.ts'
import { KeyboardView } from '../../components/KeyboardView.tsx'
import { FN_KEY_VALUE } from '../../config/nut87.ts'
import { PreferenceButtons } from '../device/PreferenceButtons.tsx'
import {
  INITIAL_KEY_TEST,
  TESTABLE_KEY_COUNT,
  keyTestReducer,
  type KeyLogEntry,
} from './keyTestLogic.ts'

const isEditable = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

/** 키보드에 아무것도 쓰지 않고, 브라우저 키 이벤트만으로 키 입력을 확인한다 */
export function KeyTestPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [state, dispatch] = useReducer(keyTestReducer, INITIAL_KEY_TEST)

  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (isEditable(event.target)) return
      // Tab 이동, Space 스크롤, F 키 동작 같은 브라우저 기본 동작을 막는다 (OS 단축키는 막을 수 없다)
      event.preventDefault()
      if (event.repeat) return
      dispatch({
        type: event.type === 'keydown' ? 'down' : 'up',
        code: event.code,
        key: event.key,
        at: event.timeStamp,
      })
    }
    const releaseAll = () => dispatch({ type: 'releaseAll' })
    window.addEventListener('keydown', handle)
    window.addEventListener('keyup', handle)
    window.addEventListener('blur', releaseAll)
    return () => {
      window.removeEventListener('keydown', handle)
      window.removeEventListener('keyup', handle)
      window.removeEventListener('blur', releaseAll)
    }
  }, [])

  const held = new Set(state.held.keys())

  return (
    <Flex vertical gap="large" style={{ maxWidth: 1200, margin: '0 auto', padding: 24 }}>
      <Flex justify="space-between" align="center" gap="middle" wrap>
        <Flex align="center" gap="small">
          <Button
            icon={<ArrowLeftOutlined />}
            onClick={() => navigate(ROUTES.home)}
            aria-label={t('keyTest.back')}
          />
          <Typography.Title level={3} style={{ margin: 0 }}>
            {t('keyTest.title')}
          </Typography.Title>
        </Flex>
        <Flex gap="small">
          <PreferenceButtons />
        </Flex>
      </Flex>
      <Card
        extra={
          <Flex gap="small" align="center">
            <Tag color={state.tested.size === TESTABLE_KEY_COUNT ? 'green' : undefined}>
              {t('keyTest.progress', { tested: state.tested.size, total: TESTABLE_KEY_COUNT })}
            </Tag>
            <Button onClick={() => dispatch({ type: 'reset' })}>{t('common.reset')}</Button>
          </Flex>
        }
        title={t('keyTest.hintTitle')}
      >
        <Flex vertical gap="middle">
          <Typography.Text type="secondary">{t('keyTest.hint')}</Typography.Text>
          <KeyboardView
            ariaLabel={t('keyTest.keyboard')}
            selected={held}
            isMarked={(key) => state.tested.has(key.value)}
            isDisabled={(key) => key.value === FN_KEY_VALUE}
            renderLabel={(key) => key.label}
            onKeyClick={() => undefined}
          />
        </Flex>
      </Card>
      <Card title={t('keyTest.logTitle')}>
        <Table<KeyLogEntry>
          size="small"
          rowKey="id"
          pagination={false}
          dataSource={[...state.log]}
          locale={{ emptyText: t('keyTest.logEmpty') }}
          columns={[
            {
              title: t('keyTest.colKey'),
              dataIndex: 'label',
              render: (label: string | null) => label ?? t('keyTest.notOnLayout'),
            },
            { title: 'code', dataIndex: 'code' },
            { title: 'key', dataIndex: 'key' },
            {
              title: t('keyTest.colHeld'),
              dataIndex: 'heldMs',
              render: (ms: number | null) => (ms === null ? t('keyTest.holding') : `${ms} ms`),
            },
          ]}
        />
      </Card>
    </Flex>
  )
}
