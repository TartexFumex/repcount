/** Setup guide (tutorial): install, camera permission, placement, tips. */
import { ExerciseIcon } from '../components/Icons'
import { useI18n } from '../i18n'
import { HOLD_IDS } from '../lib/activities'
import { EXERCISE_IDS } from '../lib/exercises'

export function Guide() {
  const { t } = useI18n()
  return (
    <main className="screen guide">
      <header className="screen-head">
        <h1>{t('guide.title')}</h1>
      </header>
      <p>{t('guide.intro')}</p>

      <section>
        <h2>{t('guide.install.title')}</h2>
        <ul>
          <li>{t('guide.install.android')}</li>
          <li>{t('guide.install.ios')}</li>
          <li>{t('guide.install.offline')}</li>
        </ul>
      </section>

      <section>
        <h2>{t('guide.camera.title')}</h2>
        <p>{t('guide.camera.body')}</p>
      </section>

      <section>
        <h2>{t('guide.place.title')}</h2>
        <ul className="placements">
          {EXERCISE_IDS.map((id) => (
            <li key={id}>
              <span className="card-icon">
                <ExerciseIcon id={id} />
              </span>
              <span>
                <b>{t(`exercise.${id}`)}</b>
                <small>{t(`guide.place.${id}`)}</small>
              </span>
            </li>
          ))}
          <li>
            <span className="card-icon hold-icons">
              {HOLD_IDS.map((id) => (
                <ExerciseIcon key={id} id={id} />
              ))}
            </span>
            <span>
              <b>{t('home.holdsTitle')}</b>
              <small>{t('guide.place.holds')}</small>
            </span>
          </li>
        </ul>
      </section>

      <section>
        <h2>{t('guide.flow.title')}</h2>
        <ol>
          <li>{t('guide.flow.1')}</li>
          <li>{t('guide.flow.2')}</li>
          <li>{t('guide.flow.3')}</li>
          <li>{t('guide.flow.4')}</li>
        </ol>
      </section>

      <section>
        <h2>{t('guide.tips.title')}</h2>
        <ul>
          <li>{t('guide.tips.light')}</li>
          <li>{t('guide.tips.clothes')}</li>
          <li>{t('guide.tips.alone')}</li>
          <li>{t('guide.tips.stable')}</li>
          <li>{t('guide.tips.strictness')}</li>
        </ul>
      </section>

      <section>
        <h2>{t('guide.privacy.title')}</h2>
        <p>{t('guide.privacy.body')}</p>
      </section>
    </main>
  )
}
