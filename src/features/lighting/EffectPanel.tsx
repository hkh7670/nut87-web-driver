import { useState } from 'react'
import { ColorPicker, Flex, Radio, Segmented, Slider, Switch, Typography } from 'antd'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { LIGHTING_EFFECTS, LIGHTING_OFF_MODE, directionValues } from '../../config/lightingEffects.ts'
import { NUT87_FEATURES } from '../../config/nut87.ts'
import type { LedEffect } from '../../hid/codecs/lighting.ts'
import { KeyboardView } from '../../components/KeyboardView.tsx'
import { EMPTY_SELECTION } from '../../components/keySelection.ts'
import { useDeviceStore } from '../../store/deviceStore.ts'
import { hexToRgb, rgbToHex, selectEffect } from './lightingLogic.ts'
import { useLedEffectSaver } from './useLedEffectSaver.ts'
import { useLiveColors } from './useLiveColors.ts'

/** 키별 사용자 지정(128)은 따로 탭이 있으므로 효과 목록에서 뺀다 */
const EFFECT_CHOICES = LIGHTING_EFFECTS.filter((effect) => effect.nameKey !== 'lighting_icon20')

export function EffectPanel() {
  const { t } = useTranslation()
  const ledEffect = useDeviceStore((s) => s.snapshot?.ledEffect)
  const save = useLedEffectSaver()
  const liveColors = useLiveColors()
  if (!ledEffect) return null

  const isOn = ledEffect.mode !== LIGHTING_OFF_MODE
  const current = EFFECT_CHOICES.find((effect) => effect.value === ledEffect.mode)
  const update = (patch: Partial<LedEffect>) => save((latest) => ({ ...latest, ...patch }))
  const toggle = (checked: boolean) =>
    checked ? save((latest) => selectEffect(latest, EFFECT_CHOICES[0])) : update({ mode: LIGHTING_OFF_MODE })

  return (
    <Flex vertical gap="large">
      <label>
        <Flex gap="small" align="center">
          <Switch checked={isOn} onChange={toggle} aria-label={t('lighting.enabled')} />
          {t('lighting.enabled')}
        </Flex>
      </label>
      <Radio.Group
        disabled={!isOn}
        value={current?.value}
        optionType="button"
        onChange={(event) => {
          const effect = EFFECT_CHOICES.find((e) => e.value === event.target.value)
          if (effect) void save((latest) => selectEffect(latest, effect))
        }}
        options={EFFECT_CHOICES.map((effect) => ({
          value: effect.value,
          label: t(`lighting.effects.${effect.nameKey}` as 'lighting.effects.lighting_icon1'),
        }))}
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}
      />
      {isOn && current && <EffectSettings ledEffect={ledEffect} onChange={update} effect={current} />}
      <KeyboardView
        ariaLabel={t('lighting.keyboard')}
        selected={EMPTY_SELECTION}
        renderLabel={(key) => key.label}
        getKeyColor={(key) => {
          const color = liveColors?.get(key.value)
          return color ? rgbToHex(color) : undefined
        }}
        onKeyClick={() => undefined}
      />
    </Flex>
  )
}

interface EffectSettingsProps {
  ledEffect: LedEffect
  effect: (typeof EFFECT_CHOICES)[number]
  onChange: (patch: Partial<LedEffect>) => Promise<void>
}

function EffectSettings({ ledEffect, effect, onChange }: EffectSettingsProps) {
  const { t } = useTranslation()
  const { brightness, speed } = NUT87_FEATURES
  return (
    <Flex vertical gap="middle" style={{ maxWidth: 480 }}>
      <SettingRow label={t('lighting.brightness')}>
        <DeviceSlider
          label={t('lighting.brightness')}
          min={brightness.min}
          max={brightness.max}
          value={ledEffect.brightness}
          onCommit={(value) => onChange({ brightness: value })}
        />
      </SettingRow>
      {effect.hasSpeed && (
        <SettingRow label={t('lighting.speed')}>
          <DeviceSlider
            label={t('lighting.speed')}
            min={speed.min}
            max={speed.max}
            value={ledEffect.speed}
            onCommit={(value) => onChange({ speed: value })}
          />
        </SettingRow>
      )}
      {effect.direction && (
        <SettingRow label={t('lighting.direction')}>
          <Segmented
            value={ledEffect.direction}
            onChange={(value) => onChange({ direction: value })}
            options={directionOptions(effect.direction, t)}
          />
        </SettingRow>
      )}
      {effect.hasColor && (
        <SettingRow label={t('lighting.color')}>
          <Flex gap="small" align="center">
            <Segmented
              value={ledEffect.colorMode}
              onChange={(value) => onChange({ colorMode: value })}
              options={[
                { value: 0, label: t('lighting.single') },
                { value: 1, label: t('lighting.rgb') },
              ]}
            />
            {ledEffect.colorMode === 0 && (
              <ColorPicker
                value={rgbToHex(ledEffect.color)}
                disabledAlpha
                onChangeComplete={(color) => {
                  const rgb = hexToRgb(color.toHexString())
                  if (rgb) onChange({ color: rgb })
                }}
              />
            )}
          </Flex>
        </SettingRow>
      )}
    </Flex>
  )
}

function directionOptions(direction: 'top' | 'left', t: (key: 'lighting.left' | 'lighting.right' | 'lighting.up' | 'lighting.down') => string) {
  const [first, second] = directionValues(direction)
  return direction === 'top'
    ? [
        { value: first, label: t('lighting.up') },
        { value: second, label: t('lighting.down') },
      ]
    : [
        { value: first, label: t('lighting.left') },
        { value: second, label: t('lighting.right') },
      ]
}

function SettingRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Flex align="center" gap="middle">
      <Typography.Text style={{ width: 80, flexShrink: 0 }}>{label}</Typography.Text>
      <div style={{ flex: 1 }}>{children}</div>
    </Flex>
  )
}

interface DeviceSliderProps {
  label: string
  min: number
  max: number
  value: number
  onCommit: (value: number) => Promise<void>
}

/** 끄는 동안만 끈 값을 보여 주고, 저장이 끝나면(실패해도) 키보드에 저장된 값으로 돌아간다 */
function DeviceSlider({ label, min, max, value, onCommit }: DeviceSliderProps) {
  const [draft, setDraft] = useState<number | null>(null)
  return (
    <Slider
      min={min}
      max={max}
      value={draft ?? value}
      onChange={setDraft}
      onChangeComplete={async (next) => {
        await onCommit(next)
        setDraft(null)
      }}
      ariaLabelForHandle={label}
    />
  )
}
