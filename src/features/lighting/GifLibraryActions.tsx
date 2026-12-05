import { App, Button, Flex, Popconfirm } from 'antd'
import { useTranslation } from 'react-i18next'
import { downloadText, errorMessage, pickFile } from '../../lib/download.ts'
import { useGifLibraryStore } from '../../store/gifLibraryStore.ts'
import { GifTooLargeError, MAX_GIF_DIMENSION, decodeGifFile } from './gifImport.ts'
import { parseGifEffect, KEY_ROW_LENGTHS, type GifEffect } from './gifLighting.ts'

/** 새로 가져온 GIF의 기본 속도 (공식 새 효과 기본값) */
const DEFAULT_GIF_SPEED = 100

interface GifLibraryActionsProps {
  selected: GifEffect | undefined
  isCustom: boolean
  onImported: (gifId: string) => void
}

const fileTitle = (file: File) => file.name.replace(/\.[^.]+$/, '')

export function GifLibraryActions({ selected, isCustom, onImported }: GifLibraryActionsProps) {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const addGif = useGifLibraryStore((s) => s.addGif)
  const removeGif = useGifLibraryStore((s) => s.removeGif)

  const save = (gif: GifEffect) => {
    addGif(gif)
    onImported(gif.gifId)
    message.success(t('lighting.gifImported'))
  }

  const importGif = async () => {
    if (typeof ImageDecoder === 'undefined') {
      message.error(t('lighting.gifUnsupported'))
      return
    }
    const file = await pickFile('.gif')
    if (!file) return
    try {
      const data = await decodeGifFile(file)
      save({ gifId: crypto.randomUUID(), name: fileTitle(file), speed: DEFAULT_GIF_SPEED, data })
    } catch (error) {
      message.error(
        error instanceof GifTooLargeError
          ? t('lighting.gifTooLarge', { max: MAX_GIF_DIMENSION })
          : t('lighting.gifImportFailed', { message: errorMessage(error) }),
      )
    }
  }

  const importJson = async () => {
    const file = await pickFile('.json')
    if (!file) return
    try {
      save(parseGifEffect(await file.text(), crypto.randomUUID()))
    } catch (error) {
      message.error(t('lighting.gifImportFailed', { message: errorMessage(error) }))
    }
  }

  // 공식 내보내기와 같은 형식이라 공식 드라이버에서도 가져올 수 있다.
  const exportJson = (gif: GifEffect) =>
    downloadText(
      `${gif.name.replace(/[<>:"/\\|?*]/g, '_') || 'gif'}.json`,
      JSON.stringify({ name: gif.name, speed: gif.speed, data: gif.data, cols: KEY_ROW_LENGTHS }, null, 2),
    )

  return (
    <Flex gap="small" wrap>
      <Button onClick={importGif}>{t('lighting.importGif')}</Button>
      <Button onClick={importJson}>{t('lighting.importJson')}</Button>
      <Button disabled={!selected} onClick={() => selected && exportJson(selected)}>
        {t('lighting.exportJson')}
      </Button>
      {isCustom && selected && (
        <Popconfirm title={t('lighting.deleteGif')} onConfirm={() => removeGif(selected.gifId)}>
          <Button danger>{t('common.delete')}</Button>
        </Popconfirm>
      )}
    </Flex>
  )
}
