import { DownloadOutlined, UploadOutlined } from '@ant-design/icons'
import { App, Button, Tooltip } from 'antd'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { errorMessage } from '../../lib/download.ts'
import { useDeviceStore } from '../../store/deviceStore.ts'
import { parseBackup, restoreBackup } from './backup.ts'
import { useSaveBackup } from './useSaveBackup.ts'

/** iconOnly: 좁은 화면에서 글자 대신 아이콘과 툴팁만 보여 준다 */
export function BackupButtons({ iconOnly = false }: { iconOnly?: boolean }) {
  const { t } = useTranslation()
  const { message, modal } = App.useApp()
  const saveBackup = useSaveBackup()
  const fileInput = useRef<HTMLInputElement>(null)

  const handleFile = async (file: File) => {
    let backup
    try {
      backup = parseBackup(await file.text())
    } catch {
      message.error(t('backup.invalidFile'))
      return
    }
    modal.confirm({
      title: t('backup.restoreConfirmTitle'),
      content: t('backup.restoreConfirmBody'),
      onOk: async () => {
        const { keyboard, reload } = useDeviceStore.getState()
        if (!keyboard) return
        try {
          await restoreBackup(keyboard.client, backup)
          message.success(t('backup.restored'))
        } catch (error) {
          message.error(t('errors.writeFailed', { message: errorMessage(error) }))
        } finally {
          // 실패해도 일부가 써졌을 수 있으므로 화면을 장치의 실제 값으로 맞춘다.
          await reload().catch(() => message.error(t('errors.initFailed')))
        }
      },
    })
  }

  return (
    <>
      <Tooltip title={iconOnly ? t('backup.backup') : undefined}>
        <Button icon={<DownloadOutlined />} onClick={saveBackup} aria-label={t('backup.backup')}>
          {!iconOnly && t('backup.backup')}
        </Button>
      </Tooltip>
      <Tooltip title={iconOnly ? t('backup.restore') : undefined}>
        <Button
          icon={<UploadOutlined />}
          onClick={() => fileInput.current?.click()}
          aria-label={t('backup.restore')}
        >
          {!iconOnly && t('backup.restore')}
        </Button>
      </Tooltip>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void handleFile(file)
        }}
      />
    </>
  )
}
