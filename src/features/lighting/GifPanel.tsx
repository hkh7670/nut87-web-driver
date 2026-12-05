import { App, Button, Flex, Progress, Radio, Typography } from 'antd'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { KeyboardView } from '../../components/KeyboardView.tsx'
import { EMPTY_SELECTION } from '../../components/keySelection.ts'
import { GIF_LIGHTING_MODE } from '../../config/lightingEffects.ts'
import { NUT87_KEYS } from '../../config/nut87.ts'
import { errorMessage } from '../../lib/download.ts'
import { useDeviceStore } from '../../store/deviceStore.ts'
import { useGifLibraryStore } from '../../store/gifLibraryStore.ts'
import { GifLibraryActions } from './GifLibraryActions.tsx'
import { BUILT_IN_GIFS, buildGifUpload, gifFrameCount, type GifEffect } from './gifLighting.ts'
import { useGifPreviewFrame } from './useGifPreview.ts'
import { useSwitchLightingMode } from './useSwitchLightingMode.ts'

export function GifPanel() {
  const { t } = useTranslation()
  const { message, modal } = App.useApp()
  const maxFrames = useDeviceStore((s) => s.snapshot?.deviceInfo.gifMaxFrames ?? 0)
  const uploadGif = useDeviceStore((s) => s.uploadGif)
  const customGifs = useGifLibraryStore((s) => s.customGifs)
  const [selectedId, setSelectedId] = useState(BUILT_IN_GIFS[0].gifId)
  const [progress, setProgress] = useState<number | null>(null)
  useSwitchLightingMode(GIF_LIGHTING_MODE)

  const allGifs = [...BUILT_IN_GIFS, ...customGifs]
  const selected = allGifs.find((gif) => gif.gifId === selectedId)
  const frame = useGifPreviewFrame(selected)
  const gifName = (gif: GifEffect) =>
    gif.text ? t(`lighting.gifNames.${gif.text}` as 'lighting.gifNames.gif_key_text2') : gif.name

  const apply = async () => {
    if (!selected) return
    if (maxFrames <= 0) {
      message.error(t('lighting.noGifSpace'))
      return
    }
    const { upload, isTruncated } = buildGifUpload(selected, maxFrames)
    if (isTruncated) {
      const confirmed = await modal.confirm({
        content: t('lighting.gifTooManyFrames', { count: gifFrameCount(selected), max: maxFrames }),
      })
      if (!confirmed) return
    }
    setProgress(0)
    try {
      await uploadGif(upload, setProgress)
      message.success(t('lighting.gifApplied'))
    } catch (error) {
      message.error(t('errors.writeFailed', { message: errorMessage(error) }))
    } finally {
      setProgress(null)
    }
  }

  const renderList = (gifs: readonly GifEffect[]) => (
    <Radio.Group
      value={selectedId}
      optionType="button"
      onChange={(event) => setSelectedId(event.target.value)}
      options={gifs.map((gif) => ({ value: gif.gifId, label: gifName(gif) }))}
      style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}
    />
  )

  return (
    <Flex vertical gap="middle">
      <Typography.Text type="secondary">{t('lighting.gifHint')}</Typography.Text>
      <Typography.Title level={5}>{t('lighting.builtInGifs')}</Typography.Title>
      {renderList(BUILT_IN_GIFS)}
      <Typography.Title level={5}>{t('lighting.customGifs')}</Typography.Title>
      {customGifs.length > 0 && renderList(customGifs)}
      <GifLibraryActions selected={selected} isCustom={customGifs.some((g) => g.gifId === selectedId)} onImported={setSelectedId} />
      <Flex gap="middle" align="center">
        <Button type="primary" onClick={apply} loading={progress !== null} disabled={!selected}>
          {t('lighting.applyGif')}
        </Button>
        {selected && <Typography.Text type="secondary">{t('lighting.gifFrames', { count: gifFrameCount(selected) })}</Typography.Text>}
        {progress !== null && (
          <Progress percent={progress} size="small" style={{ width: 240 }} aria-label={t('lighting.uploading', { percent: progress })} />
        )}
      </Flex>
      <KeyboardView
        ariaLabel={t('lighting.keyboard')}
        selected={EMPTY_SELECTION}
        renderLabel={(key) => key.label}
        getKeyColor={(key) => selected?.data[frame * NUT87_KEYS.length + NUT87_KEYS.indexOf(key)]}
        onKeyClick={() => undefined}
      />
    </Flex>
  )
}
