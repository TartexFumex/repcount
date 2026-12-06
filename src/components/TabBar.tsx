/** Bottom navigation between the main screens. */
import { useI18n } from '../i18n'
import type { Route } from '../lib/router'
import { TabIcon } from './Icons'

const TABS = [
  { route: 'home', icon: 'session', label: 'tab.session' },
  { route: 'history', icon: 'history', label: 'tab.history' },
  { route: 'settings', icon: 'settings', label: 'tab.settings' },
  { route: 'guide', icon: 'guide', label: 'tab.help' },
] as const

export function TabBar({ current, onNavigate }: { current: Route['name']; onNavigate: (route: Route) => void }) {
  const { t } = useI18n()
  return (
    <nav className="tabbar" aria-label="Navigation">
      {TABS.map((tab) => (
        <button
          key={tab.route}
          type="button"
          className={current === tab.route ? 'on' : undefined}
          aria-current={current === tab.route ? 'page' : undefined}
          onClick={() => onNavigate({ name: tab.route })}
        >
          <TabIcon name={tab.icon} />
          <span>{t(tab.label)}</span>
        </button>
      ))}
    </nav>
  )
}
