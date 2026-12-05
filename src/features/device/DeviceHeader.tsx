import { DisconnectOutlined, InfoCircleOutlined } from '@ant-design/icons'
import { Alert, App, Button, Grid, Progress, Space, Tag, Tooltip, Typography } from 'antd'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { useDeviceStore } from '../../store/deviceStore.ts'
import { BackupButtons } from '../backup/BackupButtons.tsx'
import { PreferenceButtons } from './PreferenceButtons.tsx'
import { DiagnosticsModal } from './DiagnosticsModal.tsx'
import { useReloadOnKeyPress } from './useReloadOnKeyPress.ts'

export function DeviceHeader() {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const navigate = useNavigate()
  const keyboard = useDeviceStore((s) => s.keyboard)
  const snapshot = useDeviceStore((s) => s.snapshot)
  const isDemo = useDeviceStore((s) => s.isDemo)
  const isSleeping = useDeviceStore((s) => s.isSleeping)
  const isLinkLost = useDeviceStore((s) => s.isLinkLost)
  const battery = useDeviceStore((s) => s.battery)
  const reload = useDeviceStore((s) => s.reload)
  const disconnect = useDeviceStore((s) => s.disconnect)
  const [showDiagnostics, setShowDiagnostics] = useState(false)
  const [isReloading, setIsReloading] = useState(false)
  const screens = Grid.useBreakpoint()
  // xl 미만에서는 버튼 글자를 숨겨 상단 줄이 넘치지 않게 한다
  const iconOnly = !screens.xl
  useReloadOnKeyPress()

  if (!keyboard || !snapshot) return null
  const isWireless = keyboard.model.connection === '2.4g'

  // 깨어남 알림을 놓쳤을 때를 위해 사용자가 직접 다시 읽을 수 있게 한다
  const handleReload = async () => {
    setIsReloading(true)
    try {
      await reload()
    } catch {
      message.error(t('device.linkLostRetryFailed'))
    } finally {
      setIsReloading(false)
    }
  }

  const handleDisconnect = async () => {
    await disconnect()
    navigate('/')
  }

  return (
    <>
      <header className="app-header">
        <Space size="middle" wrap className="app-header-info">
          <Typography.Text strong>{keyboard.model.productName}</Typography.Text>
          <Tag color={isWireless ? 'blue' : 'default'}>
            {isWireless ? t('device.wireless') : t('device.usb')}
          </Tag>
          {isDemo && <Tag color="orange">{t('device.demo')}</Tag>}
          <Typography.Text type="secondary" className="app-header-firmware">
            {t('device.firmware')} v{snapshot.deviceInfo.version}
          </Typography.Text>
          {isWireless && battery !== null && (
            <Tooltip title={t('device.battery')}>
              <Progress percent={battery} size={[80, 8]} />
            </Tooltip>
          )}
        </Space>
        <Space wrap>
          <BackupButtons iconOnly={iconOnly} />
          <Tooltip title={iconOnly ? t('device.diagnostics') : undefined}>
            <Button
              icon={<InfoCircleOutlined />}
              onClick={() => setShowDiagnostics(true)}
              aria-label={t('device.diagnostics')}
            >
              {!iconOnly && t('device.diagnostics')}
            </Button>
          </Tooltip>
          <PreferenceButtons />
          <Tooltip title={iconOnly ? t('device.disconnect') : undefined}>
            <Button
              icon={<DisconnectOutlined />}
              onClick={handleDisconnect}
              aria-label={t('device.disconnect')}
            >
              {!iconOnly && t('device.disconnect')}
            </Button>
          </Tooltip>
        </Space>
      </header>
      {isLinkLost ? (
        <Alert
          type="warning"
          banner
          title={t('device.linkLost')}
          action={
            <Button size="small" loading={isReloading} onClick={handleReload}>
              {t('device.linkLostRetry')}
            </Button>
          }
        />
      ) : (
        isSleeping && <Alert type="warning" banner title={t('device.sleeping')} />
      )}
      <DiagnosticsModal open={showDiagnostics} onClose={() => setShowDiagnostics(false)} />
    </>
  )
}
