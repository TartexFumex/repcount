/** Number field with large minus and plus buttons, usable with sweaty fingers. */
import { useId, useState } from 'react'
import { useI18n } from '../i18n'
import { clamp } from '../lib/workouts'

interface Props {
  label: string
  value: number
  range: { min: number; max: number }
  step?: number
  onChange: (value: number) => void
}

export function Stepper({ label, value, range, step = 1, onChange }: Props) {
  const { t } = useI18n()
  const id = useId()
  // While typing, the field may hold a value that is not valid yet ("" or "1" before "15").
  const [draft, setDraft] = useState<string | null>(null)
  const move = (delta: number) => {
    setDraft(null)
    onChange(clamp(value + delta, range))
  }
  return (
    <div className="stepper">
      <label htmlFor={id}>{label}</label>
      <button type="button" aria-label={t('editor.less', { label })} disabled={value <= range.min} onClick={() => move(-step)}>
        −
      </button>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={range.min}
        max={range.max}
        value={draft ?? value}
        onChange={(e) => {
          setDraft(e.target.value)
          const typed = e.target.valueAsNumber
          if (Number.isFinite(typed)) onChange(clamp(typed, range))
        }}
        onBlur={() => setDraft(null)}
      />
      <button type="button" aria-label={t('editor.more', { label })} disabled={value >= range.max} onClick={() => move(step)}>
        +
      </button>
    </div>
  )
}
