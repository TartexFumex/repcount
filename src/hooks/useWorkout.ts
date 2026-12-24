/** Finds a workout by id, custom (IndexedDB) or ready-made. */
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { useI18n, type MessageKey } from '../i18n'
import { db } from '../lib/db'
import { PRESETS, presetToWorkout, type Preset, type Workout } from '../lib/workouts'
import { useSettings } from './useSettings'

export const presetName = ({ id }: Preset) => id.replace(/^preset-/, 'preset.') as MessageKey

/** Undefined while loading, null when there is no such workout. */
export function useWorkout(id: string): Workout | null | undefined {
  const { t } = useI18n()
  const { settings } = useSettings()
  const stored = useLiveQuery(async () => (await db.workouts.get(id)) ?? null, [id])
  const ready = useMemo(() => {
    const preset = PRESETS.find((p) => p.id === id)
    return preset && { ...presetToWorkout(preset, t(presetName(preset))), camera: settings.presetCamera }
  }, [id, t, settings.presetCamera])
  return ready ?? stored
}
