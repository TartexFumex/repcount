/** Settings screen. Every change is saved immediately. */
import type { ReactNode } from 'react'
import { useSettings } from '../hooks/useSettings'
import { useI18n } from '../i18n'
import { JACK_ARMS_UP } from '../lib/exercises/jumpingjack'
import { PUSHUP_PEAK } from '../lib/exercises/pushup'
import { SITUP_PEAK } from '../lib/exercises/situp'
import { LIMITS, type Settings as SettingsType } from '../lib/settings'

/** A labelled row; `htmlFor` links the label to its control. */
function Row({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="set-row">
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  )
}

/** Accessible on/off switch built on a checkbox. */
function Toggle({ id, checked, onChange }: { id: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <input id={id} type="checkbox" role="switch" className="toggle" checked={checked} onChange={(e) => onChange(e.target.checked)} />
  )
}

export function Settings() {
  const { t } = useI18n()
  const { settings, update, reset } = useSettings()
  const toggle = (key: 'voice' | 'beep' | 'vibrate' | 'keepAwake') => (
    <Toggle id={`set-${key}`} checked={settings[key]} onChange={(v) => update({ [key]: v })} />
  )
  const number = (key: 'target' | 'holdTarget' | 'countdown' | 'rest' | 'autoFinish', step = 1) => (
    <input
      id={`set-${key}`}
      type="number"
      inputMode="numeric"
      min={LIMITS[key].min}
      max={LIMITS[key].max}
      step={step}
      value={settings[key]}
      onChange={(e) => {
        const value = e.target.valueAsNumber
        if (Number.isFinite(value)) update({ [key]: value } as Partial<SettingsType>)
      }}
    />
  )

  return (
    <main className="screen">
      <header className="screen-head">
        <h1>{t('settings.title')}</h1>
      </header>

      <Row id="set-language" label={t('settings.language')}>
        <select
          id="set-language"
          value={settings.language}
          onChange={(e) => update({ language: e.target.value as SettingsType['language'] })}
        >
          <option value="auto">{t('settings.language.auto')}</option>
          <option value="fr">Français</option>
          <option value="en">English</option>
        </select>
      </Row>
      <Row id="set-target" label={t('settings.target')}>
        {number('target')}
      </Row>
      <Row id="set-holdTarget" label={t('settings.holdTarget')}>
        {number('holdTarget', 5)}
      </Row>
      <Row id="set-voice" label={t('settings.voice')}>
        {toggle('voice')}
      </Row>
      <Row id="set-beep" label={t('settings.beep')}>
        {toggle('beep')}
      </Row>
      <Row id="set-vibrate" label={t('settings.vibrate')}>
        {toggle('vibrate')}
      </Row>
      <Row id="set-keepAwake" label={t('settings.keepAwake')}>
        {toggle('keepAwake')}
      </Row>

      <fieldset className="set-block">
        <legend>{t('settings.strictness')}</legend>
        <div className="segmented">
          {(['easy', 'normal', 'strict'] as const).map((level) => (
            <label key={level} className={settings.strictness === level ? 'on' : undefined}>
              <input
                type="radio"
                name="strictness"
                value={level}
                checked={settings.strictness === level}
                onChange={() => update({ strictness: level })}
              />
              {t(`settings.strictness.${level}`)}
            </label>
          ))}
        </div>
        <p className="muted small">
          {t('settings.strictness.help', {
            pushup: PUSHUP_PEAK[settings.strictness],
            situp: SITUP_PEAK[settings.strictness],
            jack: JACK_ARMS_UP[settings.strictness],
          })}
        </p>
      </fieldset>

      <Row id="set-model" label={t('settings.model')}>
        <select id="set-model" value={settings.model} onChange={(e) => update({ model: e.target.value as SettingsType['model'] })}>
          <option value="lite">{t('settings.model.lite')}</option>
          <option value="full">{t('settings.model.full')}</option>
        </select>
      </Row>
      <Row id="set-camera" label={t('settings.camera')}>
        <select
          id="set-camera"
          value={settings.facingMode}
          onChange={(e) => update({ facingMode: e.target.value as SettingsType['facingMode'] })}
        >
          <option value="user">{t('settings.camera.user')}</option>
          <option value="environment">{t('settings.camera.environment')}</option>
        </select>
      </Row>
      <Row id="set-countdown" label={t('settings.countdown')}>
        {number('countdown')}
      </Row>
      <Row id="set-rest" label={t('settings.rest')}>
        {number('rest', 15)}
      </Row>
      <Row id="set-autoFinish" label={t('settings.autoFinish')}>
        {number('autoFinish')}
      </Row>

      <p className="muted small">{t('settings.offline')}</p>
      <button type="button" className="btn ghost" onClick={reset}>
        {t('settings.reset')}
      </button>
      <p className="muted small">{t('settings.version', { v: __APP_VERSION__ })}</p>
    </main>
  )
}
