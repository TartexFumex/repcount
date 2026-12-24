/** Root component: providers, routing and the tab bar. */
import { lazy, Suspense, useEffect } from 'react'
import { TabBar } from './components/TabBar'
import { UpdateBanner } from './components/UpdateBanner'
import { usePwa } from './hooks/usePwa'
import { useRoute } from './hooks/useRoute'
import { SettingsProvider, useSettings } from './hooks/useSettings'
import { detectLanguage, I18nProvider } from './i18n'
import { isHold } from './lib/activities'
import { Guide } from './screens/Guide'
import { History } from './screens/History'
import { Home } from './screens/Home'
import { Library } from './screens/Library'
import { Settings } from './screens/Settings'
import { WorkoutDetail } from './screens/WorkoutDetail'
import { WorkoutEditor } from './screens/WorkoutEditor'
import { Workouts } from './screens/Workouts'

// The workout screen pulls in MediaPipe (~400 kB of JS): load it on demand so
// the home screen opens instantly.
const Session = lazy(() => import('./screens/Session').then((m) => ({ default: m.Session })))
const WorkoutRun = lazy(() => import('./screens/WorkoutRun').then((m) => ({ default: m.WorkoutRun })))
const HoldSession = lazy(() => import('./screens/HoldSession').then((m) => ({ default: m.HoldSession })))

function Shell() {
  const [route, navigation] = useRoute()
  const { navigate } = navigation
  const pwa = usePwa()
  const { settings, update } = useSettings()

  // Opening the guide counts as having seen it (hides the home banner).
  useEffect(() => {
    if (route.name === 'guide' && !settings.guideSeen) update({ guideSeen: true })
  }, [route.name, settings.guideSeen, update])

  // Every screen starts at its top.
  const screenKey = 'id' in route ? `${route.name}/${route.id}` : route.name
  useEffect(() => {
    // In a block: recent versions of Chrome return a promise, which React would take for a cleanup function.
    window.scrollTo(0, 0)
  }, [screenKey])

  // Workout screens are full screen, without the tab bar. Holds are timed,
  // repetition exercises are counted.
  if (route.name === 'session') {
    return (
      <Suspense fallback={<div className="session" aria-busy="true" />}>
        {isHold(route.exercise) ? (
          <HoldSession key={route.exercise} hold={route.exercise} onExit={() => navigate({ name: 'home' })} />
        ) : (
          <Session key={route.exercise} exercise={route.exercise} onExit={() => navigate({ name: 'home' })} />
        )}
      </Suspense>
    )
  }

  if (route.name === 'workout-run') {
    return (
      <Suspense fallback={<div className="session" aria-busy="true" />}>
        <WorkoutRun key={route.id} id={route.id} onExit={() => navigation.back({ name: 'workout', id: route.id })} />
      </Suspense>
    )
  }

  // The editor keeps its draft while the exercise picker, which has its own
  // route, is open: both are the same element. Its action bar replaces the tabs.
  const hasActionBar = route.name === 'workout' || route.name === 'workout-edit'

  return (
    <div className="app">
      <UpdateBanner
        needRefresh={pwa.needRefresh}
        offlineJustReady={pwa.offlineJustReady}
        onUpdate={pwa.update}
        onDismiss={pwa.dismiss}
      />
      {route.name === 'home' && <Home offlineReady={pwa.offlineReady} onNavigate={navigate} />}
      {route.name === 'history' && <History />}
      {route.name === 'settings' && <Settings />}
      {route.name === 'guide' && <Guide />}
      {route.name === 'workouts' && <Workouts navigation={navigation} />}
      {route.name === 'workout' && <WorkoutDetail key={route.id} id={route.id} navigation={navigation} />}
      {route.name === 'workout-edit' && (
        <WorkoutEditor key={route.id} id={route.id} adding={route.adding ?? false} navigation={navigation} />
      )}
      {route.name === 'library' && <Library exercise={route.exercise} navigation={navigation} />}
      {!hasActionBar && <TabBar current={route.name} onNavigate={navigate} />}
    </div>
  )
}

/** Resolves the "auto" language setting and provides the translator. */
function LocalizedShell() {
  const { settings } = useSettings()
  const lang = settings.language === 'auto' ? detectLanguage() : settings.language
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  return (
    <I18nProvider lang={lang}>
      <Shell />
    </I18nProvider>
  )
}

export default function App() {
  return (
    <SettingsProvider>
      <LocalizedShell />
    </SettingsProvider>
  )
}
