import {
  App,
  Button,
  Card,
  Descriptions,
  Flex,
  Radio,
  Segmented,
  Select,
  Slider,
  Switch,
  Typography,
} from 'antd'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { GameMode } from '../../hid/codecs/gameMode.ts'
import { FactoryResetType } from '../../hid/commands.ts'
import { LANGUAGES } from '../../i18n/index.ts'
import { errorMessage } from '../../lib/download.ts'
import { useDeviceStore } from '../../store/deviceStore.ts'
import { usePreferencesStore, type ThemeMode } from '../../store/preferencesStore.ts'
import { BackupButtons } from '../backup/BackupButtons.tsx'
import {
  KEY_DELAY,
  REPORT_RATES,
  SLEEP_MARKS,
  SLEEP_MINUTES,
  currentReportRate,
  withKeyDelay,
  withReportRate,
  withSleepMinutes,
} from './settingsLogic.ts'

const KEY_DELAYS = Array.from(
  { length: KEY_DELAY.max - KEY_DELAY.min + 1 },
  (_, i) => KEY_DELAY.min + i,
)
const LANGUAGE_LABELS = { ko: '한국어', en: 'English' } as const

export function SettingsPage() {
  const { t } = useTranslation()
  const { message, modal } = App.useApp()
  const keyboard = useDeviceStore((s) => s.keyboard)
  const snapshot = useDeviceStore((s) => s.snapshot)
  const saveGameMode = useDeviceStore((s) => s.saveGameMode)
  const factoryReset = useDeviceStore((s) => s.factoryReset)
  const [isSaving, setIsSaving] = useState(false)
  if (!keyboard || !snapshot) return null

  const mode = snapshot.gameMode
  const connection = keyboard.model.connection

  const save = async (next: GameMode) => {
    setIsSaving(true)
    try {
      await saveGameMode(next)
      message.success(t('common.saved'))
    } catch (error) {
      message.error(t('errors.writeFailed', { message: errorMessage(error) }))
    } finally {
      setIsSaving(false)
    }
  }

  const confirmReset = () =>
    modal.confirm({
      title: t('settings.resetConfirmTitle'),
      content: t('settings.resetConfirmBody'),
      okText: t('common.reset'),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await factoryReset(FactoryResetType.ALL)
          message.success(t('settings.resetDone'))
        } catch (error) {
          message.error(t('errors.writeFailed', { message: errorMessage(error) }))
        }
      },
    })

  return (
    <Flex vertical gap="large">
      <Card title={t('settings.keyboardTitle')}>
        <Flex vertical gap="large">
          <Section title={t('settings.reportRate')} description={t('settings.reportRateHint')}>
            <Radio.Group
              optionType="button"
              disabled={isSaving}
              value={currentReportRate(mode, connection)}
              onChange={(event) => void save(withReportRate(mode, connection, event.target.value))}
              options={REPORT_RATES.map((hz) => ({ value: hz, label: `${hz}Hz` }))}
            />
          </Section>
          <Section title={t('settings.keyDelay')} description={t('settings.keyDelayHint')}>
            <Radio.Group
              optionType="button"
              disabled={isSaving}
              value={mode.keyDelay}
              onChange={(event) => void save(withKeyDelay(mode, event.target.value))}
              options={KEY_DELAYS.map((delay) => ({ value: delay, label: String(delay) }))}
            />
          </Section>
          {connection === '2.4g' && <SleepSection mode={mode} disabled={isSaving} onSave={save} />}
        </Flex>
      </Card>
      <AppPreferences />
      <Card title={t('settings.deviceTitle')}>
        <Flex vertical gap="middle">
          <Descriptions
            column={1}
            items={[
              { key: 'model', label: t('settings.model'), children: keyboard.model.productName },
              {
                key: 'firmware',
                label: t('settings.firmware'),
                children: snapshot.deviceInfo.version,
              },
            ]}
          />
          <Typography.Text type="secondary">{t('settings.firmwareNote')}</Typography.Text>
        </Flex>
      </Card>
      <Card title={t('settings.resetTitle')}>
        <Flex vertical gap="middle" align="start">
          <Typography.Text type="secondary">{t('settings.resetHint')}</Typography.Text>
          <Flex gap="small" wrap>
            <BackupButtons />
            <Button danger onClick={confirmReset}>
              {t('settings.resetAll')}
            </Button>
          </Flex>
        </Flex>
      </Card>
    </Flex>
  )
}

function SleepSection({
  mode,
  disabled,
  onSave,
}: {
  mode: GameMode
  disabled: boolean
  onSave: (next: GameMode) => Promise<void>
}) {
  const { t } = useTranslation()
  const isOn = mode.sleepMinutes > 0
  const [draft, setDraft] = useState<number | null>(null)
  return (
    <Section title={t('settings.sleep')} description={t('settings.sleepHint')}>
      <Switch
        aria-label={t('settings.sleep')}
        checked={isOn}
        disabled={disabled}
        onChange={(checked) => void onSave(withSleepMinutes(mode, checked ? SLEEP_MINUTES.min : 0))}
        style={{ alignSelf: 'start' }}
      />
      {isOn && (
        <Flex vertical>
          <Typography.Text>
            {t('settings.sleepAfter', { minutes: draft ?? mode.sleepMinutes })}
          </Typography.Text>
          <Slider
            min={SLEEP_MINUTES.min}
            max={SLEEP_MINUTES.max}
            marks={Object.fromEntries(SLEEP_MARKS.map((m) => [m, `${m}min`]))}
            value={draft ?? mode.sleepMinutes}
            disabled={disabled}
            onChange={setDraft}
            onChangeComplete={(minutes) => {
              setDraft(null)
              void onSave(withSleepMinutes(mode, minutes))
            }}
            aria-label={t('settings.sleepMinutes')}
          />
        </Flex>
      )}
    </Section>
  )
}

function AppPreferences() {
  const { t } = useTranslation()
  const theme = usePreferencesStore((s) => s.theme)
  const setTheme = usePreferencesStore((s) => s.setTheme)
  const language = usePreferencesStore((s) => s.language)
  const setLanguage = usePreferencesStore((s) => s.setLanguage)
  return (
    <Card title={t('settings.appTitle')}>
      <Flex vertical gap="large">
        <Section title={t('settings.theme')}>
          <Segmented<ThemeMode>
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'light', label: t('settings.themeLight') },
              { value: 'dark', label: t('settings.themeDark') },
            ]}
            style={{ alignSelf: 'start' }}
          />
        </Section>
        <Section title={t('settings.language')}>
          <Select
            aria-label={t('settings.language')}
            value={language}
            onChange={setLanguage}
            options={LANGUAGES.map((value) => ({ value, label: LANGUAGE_LABELS[value] }))}
            style={{ width: 160 }}
          />
        </Section>
      </Flex>
    </Card>
  )
}

function Section({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <Flex vertical gap={8}>
      <Typography.Text strong>{title}</Typography.Text>
      {description && <Typography.Text type="secondary">{description}</Typography.Text>}
      {children}
    </Flex>
  )
}
