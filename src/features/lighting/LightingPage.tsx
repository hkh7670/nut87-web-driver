import { Card, Tabs } from 'antd'
import './lighting.css'
import { useTranslation } from 'react-i18next'
import { CustomColorPanel } from './CustomColorPanel.tsx'
import { EffectPanel } from './EffectPanel.tsx'
import { GifPanel } from './GifPanel.tsx'
import { AiLightingPanel } from './ai/AiLightingPanel.tsx'
import { MusicPanel } from './music/MusicPanel.tsx'
import { useLedEffectSync } from './useLedEffectSync.ts'

export function LightingPage() {
  const { t } = useTranslation()
  useLedEffectSync()
  return (
    <Card>
      <Tabs
        destroyOnHidden
        items={[
          { key: 'effect', label: t('lighting.tabEffect'), children: <EffectPanel /> },
          { key: 'custom', label: t('lighting.tabCustom'), children: <CustomColorPanel /> },
          { key: 'music', label: t('lighting.tabMusic'), children: <MusicPanel /> },
          { key: 'gif', label: t('lighting.tabGif'), children: <GifPanel /> },
          { key: 'ai', label: t('lighting.tabAi'), children: <AiLightingPanel /> },
        ]}
      />
    </Card>
  )
}
