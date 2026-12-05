import { App } from 'antd'
import { useTranslation } from 'react-i18next'
import type { LedEffect } from '../../hid/codecs/lighting.ts'
import { errorMessage } from '../../lib/download.ts'
import { useDeviceStore } from '../../store/deviceStore.ts'

/** 직전 변경까지 반영된 LED 효과를 바탕으로 새 효과를 키보드에 쓰고, 실패하면 오류를 알린다 */
export function useLedEffectSaver(): (update: (current: LedEffect) => LedEffect) => Promise<void> {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const updateLedEffect = useDeviceStore((s) => s.updateLedEffect)
  return async (update) => {
    try {
      await updateLedEffect(update)
    } catch (error) {
      message.error(t('errors.writeFailed', { message: errorMessage(error) }))
    }
  }
}
