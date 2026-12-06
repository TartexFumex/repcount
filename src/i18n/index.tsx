/**
 * Minimal internationalisation layer (French and English).
 *
 * A dedicated library would be overkill for two languages: this module gives
 * a typed `t()` function (unknown keys are compile errors), {placeholder}
 * interpolation and plural selection through Intl.PluralRules.
 */
import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { en, type MessageKey, type Messages } from './en'
import { fr } from './fr'

export type Language = 'fr' | 'en'
export const LANGUAGES: readonly Language[] = ['fr', 'en']

const CATALOGUES: Record<Language, Messages> = { fr, en }

/** Values that can be injected in a message. */
export type Params = Record<string, string | number>

/** Keys that have `_one` / `_other` plural variants, without the suffix. */
export type PluralKey = {
  [K in MessageKey]: K extends `${infer Base}_other` ? Base : never
}[MessageKey]

/** Replaces every {name} placeholder with the matching parameter. */
export function interpolate(template: string, params: Params = {}): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  )
}

/**
 * Picks the best supported language from the browser preferences
 * (e.g. "fr-FR" -> "fr"), defaulting to English.
 */
export function detectLanguage(preferred: readonly string[] = navigator.languages ?? [navigator.language]): Language {
  for (const tag of preferred) {
    const base = tag?.toLowerCase().split('-')[0]
    if (base && (LANGUAGES as readonly string[]).includes(base)) return base as Language
  }
  return 'en'
}

/** Translation helpers bound to one language. */
export interface Translator {
  lang: Language
  /** Translates a key, falling back to English then to the key itself. */
  t: (key: MessageKey, params?: Params) => string
  /** Translates a plural key using `n` both to choose the form and as {n}. */
  tn: (key: PluralKey, n: number, params?: Params) => string
  /** Formats a number for the language (e.g. 2,3 in French). */
  num: (value: number, maximumFractionDigits?: number) => string
}

export function createTranslator(lang: Language): Translator {
  const messages = CATALOGUES[lang]
  const rules = new Intl.PluralRules(lang)
  const t = (key: MessageKey, params?: Params) => interpolate(messages[key] ?? en[key] ?? key, params)
  const tn = (key: PluralKey, n: number, params?: Params) => {
    // French treats 0 and 1 as singular; English only 1: Intl handles both.
    const form = rules.select(n) === 'one' ? 'one' : 'other'
    return t(`${key}_${form}` as MessageKey, { n, ...params })
  }
  const num = (value: number, maximumFractionDigits = 1) =>
    new Intl.NumberFormat(lang, { maximumFractionDigits }).format(value)
  return { lang, t, tn, num }
}

const I18nContext = createContext<Translator>(createTranslator('en'))

export function I18nProvider({ lang, children }: { lang: Language; children: ReactNode }) {
  const value = useMemo(() => createTranslator(lang), [lang])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

/** Hook giving access to `t`, `tn`, `num` and the current language. */
export function useI18n(): Translator {
  return useContext(I18nContext)
}

export type { MessageKey }
