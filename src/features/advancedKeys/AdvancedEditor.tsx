import { Flex, InputNumber, Radio, Segmented, Select, Typography } from 'antd'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { KeycodeItem } from '../../config/keycodes.ts'
import { NUT87_KEYS, type KeyDef } from '../../config/nut87.ts'
import type { Language } from '../../i18n/index.ts'
import type { AdvancedForm } from './advancedForm.ts'
import {
  ADVANCED_KEY_ITEMS,
  ADVANCED_KINDS,
  CB_MODIFIER_ITEMS,
  CB_REGULAR_ITEMS,
  MT_TIME,
  SOCD_MODES,
  canBindAdvanced,
  type AdvancedKind,
} from './advancedLogic.ts'

interface AdvancedEditorProps {
  editingKey: KeyDef
  form: AdvancedForm
  language: Language
  onChange: (form: AdvancedForm) => void
}

export function AdvancedEditor({ editingKey, form, language, onChange }: AdvancedEditorProps) {
  const { t } = useTranslation()
  const set = (patch: Partial<AdvancedForm>) => onChange({ ...form, ...patch })
  const keySelect = (
    label: string,
    items: readonly KeycodeItem[],
    value: number | null,
    pick: (v: number | null) => void,
    allowClear = false,
  ) => (
    <Field label={label}>
      <Select
        style={{ width: '100%' }}
        showSearch={{ optionFilterProp: 'label' }}
        allowClear={allowClear}
        value={value}
        onChange={(v) => pick(v ?? null)}
        options={items.map((item) => ({ value: item.value, label: item.label[language] }))}
        aria-label={label}
      />
    </Field>
  )

  return (
    <Flex vertical gap="middle">
      <Segmented<AdvancedKind>
        value={form.kind}
        onChange={(kind) => set({ kind })}
        options={ADVANCED_KINDS.map((kind) => ({
          value: kind,
          label: t(`advancedKeys.kinds.${kind}`),
        }))}
      />
      <Typography.Text type="secondary">
        {t(`advancedKeys.descriptions.${form.kind}`)}
      </Typography.Text>
      {form.kind === 'SOCD' && (
        <>
          <Field label={t('advancedKeys.socdPartner')}>
            <Select
              style={{ width: '100%' }}
              showSearch={{ optionFilterProp: 'label' }}
              value={form.socdPartner}
              onChange={(socdPartner) => set({ socdPartner })}
              options={NUT87_KEYS.filter(
                (k) => k.value !== editingKey.value && canBindAdvanced(k),
              ).map((k) => ({
                value: k.value,
                label: k.label,
              }))}
              aria-label={t('advancedKeys.socdPartner')}
            />
          </Field>
          <Radio.Group
            value={form.socdMode}
            onChange={(event) => set({ socdMode: event.target.value })}
            style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
            options={SOCD_MODES.map((mode) => ({
              value: mode,
              label: (
                <span>
                  {t(`advancedKeys.socdModes.${mode}.name`)}{' '}
                  <Typography.Text type="secondary">
                    {t(`advancedKeys.socdModes.${mode}.description`)}
                  </Typography.Text>
                </span>
              ),
            }))}
          />
        </>
      )}
      {form.kind === 'MT' && (
        <>
          {keySelect(t('advancedKeys.mtHold'), ADVANCED_KEY_ITEMS, form.mtHold, (mtHold) =>
            set({ mtHold }),
          )}
          {keySelect(t('advancedKeys.mtTap'), ADVANCED_KEY_ITEMS, form.mtTap, (mtTap) =>
            set({ mtTap }),
          )}
          <Field label={t('advancedKeys.mtTime')}>
            <InputNumber
              min={MT_TIME.min}
              max={MT_TIME.max}
              step={MT_TIME.step}
              value={form.mtTimeMs}
              onChange={(ms) => set({ mtTimeMs: ms ?? MT_TIME.default })}
              suffix="ms"
              aria-label={t('advancedKeys.mtTime')}
            />
          </Field>
        </>
      )}
      {form.kind === 'TGL' &&
        keySelect(t('advancedKeys.tglKey'), ADVANCED_KEY_ITEMS, form.tglCode, (tglCode) =>
          set({ tglCode }),
        )}
      {form.kind === 'CB' && (
        <>
          {keySelect(
            t('advancedKeys.cbHotkey1'),
            CB_MODIFIER_ITEMS,
            form.cbModifier1,
            (cbModifier1) => set({ cbModifier1 }),
            true,
          )}
          {keySelect(
            t('advancedKeys.cbHotkey2'),
            CB_MODIFIER_ITEMS,
            form.cbModifier2,
            (cbModifier2) => set({ cbModifier2 }),
            true,
          )}
          {keySelect(t('advancedKeys.cbKey'), CB_REGULAR_ITEMS, form.cbCode, (cbCode) =>
            set({ cbCode }),
          )}
        </>
      )}
    </Flex>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Flex vertical gap={4}>
      <Typography.Text>{label}</Typography.Text>
      {children}
    </Flex>
  )
}
