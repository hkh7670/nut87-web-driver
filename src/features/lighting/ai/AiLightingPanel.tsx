import { App, Button, ColorPicker, Flex, Radio, Slider, Typography } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { KeyboardView } from '../../../components/KeyboardView.tsx'
import { EMPTY_SELECTION } from '../../../components/keySelection.ts'
import { NUT87_LAYOUT_SIZE } from '../../../config/nut87.ts'
import type { MusicFrameEntry } from '../../../hid/nut87Client.ts'
import { errorMessage } from '../../../lib/download.ts'
import { useDeviceStore } from '../../../store/deviceStore.ts'
import { rgbToHex } from '../lightingLogic.ts'
import { createFrameSender } from '../music/frameSender.ts'
import { defaultParams, type AiParamValues } from './aiPreset.ts'
import { AI_PRESETS } from './aiPresets.ts'
import { sampleKeyColors } from './keySampler.ts'

const CANVAS_WIDTH = 800
const CANVAS_HEIGHT = Math.round((CANVAS_WIDTH * NUT87_LAYOUT_SIZE.height) / NUT87_LAYOUT_SIZE.width)
/** 공식과 같은 샘플링·전송 간격 */
const SAMPLE_INTERVAL_MS = 50

export function AiLightingPanel() {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const [presetId, setPresetId] = useState(AI_PRESETS[0].id)
  const preset = AI_PRESETS.find((p) => p.id === presetId) ?? AI_PRESETS[0]
  const [params, setParams] = useState<AiParamValues>(() => defaultParams(preset.params))
  const [isSending, setIsSending] = useState(false)
  const [sampled, setSampled] = useState<MusicFrameEntry[]>([])
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const paramsRef = useRef(params)

  useEffect(() => {
    paramsRef.current = params
  }, [params])

  // 프리셋 애니메이션을 그린다
  useEffect(() => {
    const context = canvasRef.current?.getContext('2d', { willReadFrequently: true })
    if (!context) return
    const render = preset.createRenderer()
    let last = performance.now()
    let frame = requestAnimationFrame(function draw(now) {
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.globalAlpha = 1
      context.globalCompositeOperation = 'source-over'
      context.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)
      render({ context, width: CANVAS_WIDTH, height: CANVAS_HEIGHT }, now - last, paramsRef.current)
      last = now
      frame = requestAnimationFrame(draw)
    })
    return () => cancelAnimationFrame(frame)
  }, [preset])

  // 캔버스를 키 위치대로 샘플링해 미리보기와 키보드에 보낸다
  useEffect(() => {
    const context = canvasRef.current?.getContext('2d', { willReadFrequently: true })
    if (!context) return
    const sender = createFrameSender(
      (entries: MusicFrameEntry[]) => useDeviceStore.getState().sendMusicFrame(entries),
      (error) => {
        setIsSending(false)
        message.error(t('errors.writeFailed', { message: errorMessage(error) }))
      },
    )
    const timer = window.setInterval(() => {
      const entries = sampleKeyColors((x, y, w, h) => context.getImageData(x, y, w, h).data, CANVAS_WIDTH, CANVAS_HEIGHT)
      setSampled(entries)
      if (isSending) sender.push(entries)
    }, SAMPLE_INTERVAL_MS)
    return () => {
      window.clearInterval(timer)
      sender.dispose()
    }
  }, [isSending, message, t])

  const choosePreset = (id: string) => {
    const next = AI_PRESETS.find((p) => p.id === id)
    if (!next) return
    setPresetId(id)
    setParams(defaultParams(next.params))
  }
  const colorBySlot = new Map(sampled.map((entry) => [entry.slot, entry.color]))

  return (
    <Flex vertical gap="middle">
      <Typography.Text type="secondary">{t('lighting.aiHint')}</Typography.Text>
      <Radio.Group
        value={presetId}
        optionType="button"
        onChange={(event) => choosePreset(event.target.value)}
        options={AI_PRESETS.map((p) => ({
          value: p.id,
          label: `${p.icon} ${t(`lighting.aiPresets.${p.id}` as 'lighting.aiPresets.rainbow-fireworks')}`,
        }))}
      />
      <Flex gap="middle" align="center">
        <Button type={isSending ? 'default' : 'primary'} onClick={() => setIsSending((value) => !value)}>
          {isSending ? t('lighting.aiStop') : t('lighting.aiStart')}
        </Button>
        {isSending && <Typography.Text type="success">{t('lighting.aiSending')}</Typography.Text>}
      </Flex>
      <canvas
        ref={canvasRef}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        style={{ width: '100%', maxWidth: CANVAS_WIDTH, borderRadius: 8, background: '#000' }}
      />
      <KeyboardView
        ariaLabel={t('lighting.keyboard')}
        selected={EMPTY_SELECTION}
        renderLabel={(key) => key.label}
        getKeyColor={(key) => {
          const color = colorBySlot.get(key.value)
          return color ? rgbToHex(color) : undefined
        }}
        onKeyClick={() => undefined}
      />
      <Flex justify="space-between" align="center" style={{ maxWidth: 640 }}>
        <Typography.Text strong>{t('lighting.aiParams')}</Typography.Text>
        <Button size="small" onClick={() => setParams(defaultParams(preset.params))}>
          {t('lighting.aiResetParams')}
        </Button>
      </Flex>
      <Flex vertical gap={4} style={{ maxWidth: 640 }}>
        {preset.params.map((param) => (
          <Flex key={param.key} align="center" gap="middle">
            <Typography.Text style={{ width: 240, flexShrink: 0 }}>
              {t(`lighting.aiParamNames.${param.key}` as 'lighting.aiParamNames.speed')}
            </Typography.Text>
            {param.type === 'slider' ? (
              <Slider
                style={{ flex: 1 }}
                min={param.min}
                max={param.max}
                step={param.step}
                value={Number(params[param.key] ?? param.default)}
                onChange={(value) => setParams((current) => ({ ...current, [param.key]: value }))}
              />
            ) : (
              <ColorPicker
                disabledAlpha
                value={String(params[param.key] ?? param.default)}
                onChangeComplete={(color) => setParams((current) => ({ ...current, [param.key]: color.toHexString() }))}
              />
            )}
          </Flex>
        ))}
      </Flex>
    </Flex>
  )
}
