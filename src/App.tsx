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
import { Settings } from './screens/Settings'

// The workout screen pulls in MediaPipe (~400 kB of JS): load it on demand so
// the home screen opens instantly.
const Session = lazy(() => import('./screens/Session').then((m) => ({ default: m.Session })))
const HoldSession = lazy(() => import('./screens/HoldSession').then((m) => ({ default: m.HoldSession })))

function Shell() {
  const [route, navigate] = useRoute()
  const pwa = usePwa()
  const { settings, update } = useSettings()

  // Opening the guide counts as having seen it (hides the home banner).
  useEffect(() => {
    if (route.name === 'guide' && !settings.guideSeen) update({ guideSeen: true })
  }, [route.name, settings.guideSeen, update])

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
      <TabBar current={route.name} onNavigate={navigate} />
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
