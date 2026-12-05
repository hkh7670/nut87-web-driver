import { App, Button, ColorPicker, Flex, Typography } from 'antd'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { KeyboardView } from '../../components/KeyboardView.tsx'
import { EMPTY_SELECTION, nextSelection } from '../../components/keySelection.ts'
import { CUSTOM_LIGHTING_MODE } from '../../config/lightingEffects.ts'
import { NUT87_KEYS } from '../../config/nut87.ts'
import type { Rgb } from '../../hid/codecs/lighting.ts'
import { errorMessage } from '../../lib/download.ts'
import { useDeviceStore } from '../../store/deviceStore.ts'
import { applyColor, hexToRgb, rgbToHex } from './lightingLogic.ts'
import { useSwitchLightingMode } from './useSwitchLightingMode.ts'

const SWATCHES = ['#ff0000', '#ff6000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff', '#ffffff', '#000000']

export function CustomColorPanel() {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const snapshot = useDeviceStore((s) => s.snapshot)
  const updateCustomLed = useDeviceStore((s) => s.updateCustomLed)
  const [selected, setSelected] = useState(EMPTY_SELECTION)

  useSwitchLightingMode(CUSTOM_LIGHTING_MODE)

  if (!snapshot) return null
  const colors = snapshot.customLed

  const paint = async (color: Rgb) => {
    if (selected.size === 0) {
      message.warning(t('customKeys.selectKeyFirst'))
      return
    }
    try {
      const slots = [...selected]
      await updateCustomLed((latest) => applyColor(latest, slots, color))
    } catch (error) {
      message.error(t('errors.writeFailed', { message: errorMessage(error) }))
    }
  }

  return (
    <Flex vertical gap="middle">
      <Typography.Text type="secondary">{t('lighting.customHint')}</Typography.Text>
      <Flex gap="small" wrap align="center">
        <Button onClick={() => setSelected(new Set(NUT87_KEYS.map((k) => k.value)))}>{t('lighting.selectAll')}</Button>
        <Button onClick={() => setSelected(EMPTY_SELECTION)}>{t('lighting.clearSelection')}</Button>
        <Typography.Text style={{ marginInlineStart: 16 }}>{t('lighting.paintColor')}</Typography.Text>
        {SWATCHES.map((hex) => (
          <button
            key={hex}
            type="button"
            className="lighting-swatch"
            style={{ background: hex }}
            aria-label={t('lighting.apply', { color: hex })}
            title={hex}
            onClick={() => {
              const rgb = hexToRgb(hex)
              if (rgb) void paint(rgb)
            }}
          />
        ))}
        <ColorPicker
          disabledAlpha
          defaultValue="#ff6000"
          showText={() => t('lighting.customColor')}
          onChangeComplete={(color) => {
            const rgb = hexToRgb(color.toHexString())
            if (rgb) void paint(rgb)
          }}
        />
      </Flex>
      <KeyboardView
        ariaLabel={t('lighting.keyboard')}
        selected={selected}
        renderLabel={(key) => key.label}
        getKeyColor={(key) => rgbToHex(colors[key.value])}
        onKeyClick={(key, event) => setSelected((current) => nextSelection(current, key.value, event))}
      />
    </Flex>
  )
}
