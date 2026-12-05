import { Modal } from 'antd'
import { useTranslation } from 'react-i18next'
import { useDeviceStore } from '../../store/deviceStore.ts'
import { usePreferencesStore } from '../../store/preferencesStore.ts'
import { useSaveBackup } from './useSaveBackup.ts'

/** 실제 키보드를 처음 연결했을 때 한 번 백업을 권한다 (데모 모드는 제외) */
export function BackupReminder() {
  const { t } = useTranslation()
  const keyboard = useDeviceStore((s) => s.keyboard)
  const isDemo = useDeviceStore((s) => s.isDemo)
  const seen = usePreferencesStore((s) => s.backupReminderSeen)
  const markSeen = usePreferencesStore((s) => s.markBackupReminderSeen)
  const saveBackup = useSaveBackup()

  const productName = keyboard?.model.productName
  const open = Boolean(productName) && !isDemo && !seen.includes(productName!)

  return (
    <Modal
      open={open}
      title={t('backup.reminderTitle')}
      okText={t('backup.reminderOk')}
      cancelText={t('backup.reminderLater')}
      onOk={() => {
        saveBackup()
        markSeen(productName!)
      }}
      onCancel={() => markSeen(productName!)}
    >
      {t('backup.reminderBody')}
    </Modal>
  )
}
