import { ExperimentOutlined, UsbOutlined, WifiOutlined } from '@ant-design/icons'
import { Alert, App, Button, Card, Flex, Space, Typography } from 'antd'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { ROUTES } from '../../app/routes.ts'
import type { ConnectionType } from '../../config/nut87.ts'
import { useDeviceStore } from '../../store/deviceStore.ts'
import { PreferenceButtons } from '../device/PreferenceButtons.tsx'
import './home.css'

const isWebHidSupported = () => typeof navigator !== 'undefined' && 'hid' in navigator

export function HomePage() {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const navigate = useNavigate()
  const status = useDeviceStore((s) => s.status)
  const lastError = useDeviceStore((s) => s.lastError)
  const connect = useDeviceStore((s) => s.connect)
  const connectDemo = useDeviceStore((s) => s.connectDemo)
  const autoReconnect = useDeviceStore((s) => s.autoReconnect)
  const supported = isWebHidSupported()

  useEffect(() => {
    if (status === 'ready') navigate(ROUTES.customKeys)
  }, [status, navigate])

  // 공식 드라이버처럼, 이미 권한을 준 키보드가 있으면 처음 열 때 한 번 자동으로 다시 연결한다.
  // 실패하면 lastError가 홈 화면에 표시되므로 여기서는 따로 알리지 않는다.
  useEffect(() => {
    if (supported) autoReconnect(navigator.hid).catch(() => undefined)
  }, [supported, autoReconnect])

  const handleConnect = () => {
    connect(navigator.hid, 'request').catch(() => message.error(t('errors.connectFailed')))
  }

  const handleDemo = (connection: ConnectionType) => {
    connectDemo(connection).catch(() => message.error(t('errors.initFailed')))
  }

  return (
    <Flex vertical align="center" justify="center" className="home">
      <div className="home-preferences">
        <PreferenceButtons />
      </div>
      <Card className="home-card">
        <Space orientation="vertical" size="large" style={{ width: '100%' }}>
          <div>
            <Typography.Title level={2} style={{ marginBottom: 0 }}>
              {t('app.title')}
            </Typography.Title>
            <Typography.Text type="secondary">{t('app.subtitle')}</Typography.Text>
          </div>
          {!supported && <Alert type="error" showIcon title={t('home.webHidUnsupported')} />}
          {lastError && <Alert type="warning" showIcon title={t(lastError)} />}
          <Typography.Paragraph>{t('home.connectHint')}</Typography.Paragraph>
          <Alert type="info" showIcon title={t('home.bluetoothNotSupported')} />
          <Button
            type="primary"
            size="large"
            block
            icon={<UsbOutlined />}
            disabled={!supported}
            loading={status === 'connecting'}
            onClick={handleConnect}
          >
            {status === 'connecting' ? t('home.connecting') : t('home.connect')}
          </Button>
          <div>
            <Typography.Text type="secondary">{t('home.demoHint')}</Typography.Text>
            <Flex gap={8} style={{ marginTop: 8 }}>
              <Button icon={<ExperimentOutlined />} onClick={() => handleDemo('usb')}>
                {t('home.demoUsb')}
              </Button>
              <Button icon={<WifiOutlined />} onClick={() => handleDemo('2.4g')}>
                {t('home.demo24g')}
              </Button>
              <Button type="link" onClick={() => navigate(ROUTES.keyTest)}>
                {t('home.openKeyTest')}
              </Button>
            </Flex>
          </div>
        </Space>
      </Card>
    </Flex>
  )
}
