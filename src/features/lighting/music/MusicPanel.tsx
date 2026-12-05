import { Alert, App, Button, Flex, Radio, Select, Slider, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import { KeyboardView } from '../../../components/KeyboardView.tsx'
import { EMPTY_SELECTION } from '../../../components/keySelection.ts'
import { errorMessage } from '../../../lib/download.ts'
import { useMusicSettingsStore } from '../../../store/musicSettingsStore.ts'
import { rgbToHex } from '../lightingLogic.ts'
import { NoAudioTrackError } from './audioLevel.ts'
import { MUSIC_BACKGROUNDS } from './musicBackgrounds.ts'
import { KEY_GRID_POSITIONS } from './musicGrid.ts'
import { MUSIC_MODES } from './musicVisualizer.ts'
import { useMusicSync } from './useMusicSync.ts'

const POSITION_BY_SLOT = new Map(KEY_GRID_POSITIONS.map((p) => [p.key.value, p]))
const isCaptureSupported = () => typeof navigator.mediaDevices?.getDisplayMedia === 'function'

export function MusicPanel() {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const settings = useMusicSettingsStore()
  const sync = useMusicSync((error) => message.error(t('errors.writeFailed', { message: errorMessage(error) })))

  const start = async () => {
    try {
      await sync.start()
    } catch (error) {
      if (error instanceof DOMException && error.name === 'NotAllowedError') return
      message.error(error instanceof NoAudioTrackError ? t('lighting.musicNoAudio') : t('lighting.musicFailed', { message: errorMessage(error) }))
    }
  }

  return (
    <Flex vertical gap="middle">
      <Typography.Text type="secondary">{t('lighting.musicHint')}</Typography.Text>
      {!isCaptureSupported() && <Alert type="warning" showIcon title={t('lighting.musicUnsupported')} />}
      <Flex gap="middle" align="center">
        {sync.isRunning ? (
          <Button key="stop" onClick={sync.stop}>{t('lighting.musicStop')}</Button>
        ) : (
          <Button key="start" type="primary" onClick={start} loading={sync.isStarting} disabled={!isCaptureSupported()}>
            {t('lighting.musicStart')}
          </Button>
        )}
        {sync.isRunning && <Typography.Text type="success">{t('lighting.musicListening')}</Typography.Text>}
      </Flex>
      <Typography.Text strong>{t('lighting.musicMode')}</Typography.Text>
      <Radio.Group
        value={settings.mode}
        optionType="button"
        onChange={(event) => settings.update({ mode: event.target.value })}
        options={MUSIC_MODES.map((mode) => ({ value: mode, label: t(`lighting.musicModes.m${mode}`) }))}
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}
      />
      <Flex vertical gap="small" style={{ maxWidth: 480 }}>
        <Typography.Text strong>{t('lighting.musicBackground')}</Typography.Text>
        <Select
          value={settings.background}
          onChange={(background) => settings.update({ background })}
          options={MUSIC_BACKGROUNDS.map((value) => ({ value, label: t(`lighting.musicBackgrounds.b${value}`) }))}
          aria-label={t('lighting.musicBackground')}
        />
        <Typography.Text strong>{t('lighting.musicAmplitude')}</Typography.Text>
        <Slider min={1} max={100} value={settings.amplitude} onChange={(amplitude) => settings.update({ amplitude })} />
        <Typography.Text strong>{t('lighting.musicBackgroundBrightness')}</Typography.Text>
        <Slider
          min={10}
          max={100}
          value={settings.backgroundBrightness}
          onChange={(backgroundBrightness) => settings.update({ backgroundBrightness })}
        />
      </Flex>
      <KeyboardView
        ariaLabel={t('lighting.keyboard')}
        selected={EMPTY_SELECTION}
        renderLabel={(key) => key.label}
        getKeyColor={(key) => {
          const position = POSITION_BY_SLOT.get(key.value)
          const color = position && sync.preview?.[position.row][position.col]
          return color ? rgbToHex(color) : undefined
        }}
        onKeyClick={() => undefined}
      />
    </Flex>
  )
}
