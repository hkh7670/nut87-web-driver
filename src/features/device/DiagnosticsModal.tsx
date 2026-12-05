import { Descriptions, Modal, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import { useDeviceStore } from '../../store/deviceStore.ts'

interface DiagnosticsModalProps {
  open: boolean
  onClose: () => void
}

const hex = (value: number, digits = 4) => `0x${value.toString(16).toUpperCase().padStart(digits, '0')}`

export function DiagnosticsModal({ open, onClose }: DiagnosticsModalProps) {
  const { t } = useTranslation()
  const keyboard = useDeviceStore((s) => s.keyboard)
  const snapshot = useDeviceStore((s) => s.snapshot)
  if (!keyboard || !snapshot) return null
  const { diagnostics } = keyboard
  const info = snapshot.deviceInfo

  const items = [
    [t('diagnostics.productName'), diagnostics.productName],
    [t('diagnostics.productId'), hex(diagnostics.productId)],
    [t('diagnostics.connection'), diagnostics.connection],
    [t('diagnostics.usagePages'), diagnostics.usagePages.map((p) => hex(p)).join(', ')],
    [t('diagnostics.controlUsagePage'), hex(diagnostics.controlUsagePage)],
    [t('diagnostics.packetSize'), `${diagnostics.packetSize} B`],
    [t('diagnostics.bulkInterface'), diagnostics.hasBulkInterface ? t('diagnostics.present') : t('diagnostics.absent')],
    [t('diagnostics.firmware'), info.version],
    [t('diagnostics.frameVersion'), info.frameVersion],
    [t('diagnostics.lightingVersion'), info.lightingVersion],
    [t('diagnostics.macroSpace'), `${info.macroSpaceSize} B`],
    [t('diagnostics.gifMaxFrames'), String(info.gifMaxFrames)],
  ] as const

  const asText = items.map(([label, value]) => `${label}: ${value}`).join('\n')

  return (
    <Modal open={open} onCancel={onClose} footer={null} title={t('diagnostics.title')}>
      <Typography.Paragraph type="secondary">{t('diagnostics.description')}</Typography.Paragraph>
      <Descriptions
        column={1}
        size="small"
        bordered
        items={items.map(([label, value]) => ({ key: label, label, children: String(value) }))}
      />
      <Typography.Paragraph copyable={{ text: asText }} style={{ marginTop: 12 }}>
        {t('diagnostics.copy')}
      </Typography.Paragraph>
    </Modal>
  )
}
