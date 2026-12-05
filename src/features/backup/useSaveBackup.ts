import { App } from 'antd'
import { useTranslation } from 'react-i18next'
import { downloadText } from '../../lib/download.ts'
import { useDeviceStore } from '../../store/deviceStore.ts'
import { backupFileName, createBackup } from './backup.ts'

/** 현재 스냅숏을 백업 파일로 내려받는다 */
export function useSaveBackup(): () => void {
  const { t } = useTranslation()
  const { message } = App.useApp()
  return () => {
    const { snapshot } = useDeviceStore.getState()
    if (!snapshot) return
    const backup = createBackup(snapshot)
    downloadText(backupFileName(backup), JSON.stringify(backup, null, 2))
    message.success(t('backup.saved'))
  }
}
