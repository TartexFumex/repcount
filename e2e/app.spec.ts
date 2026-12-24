import { expect, test, type Page } from '@playwright/test'

/**
 * Waits until the service worker is installed (everything precached), then
 * reloads so that it controls the page, like a second visit of a real user.
 */
async function waitForServiceWorker(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
}

/** Presets the settings in localStorage before the app first starts. */
async function presetSettings(page: Page, settings: Record<string, unknown>) {
  await page.addInitScript((s) => {
    // Only on the first load: later reloads must keep what the test changed.
    if (localStorage.getItem('repcount.settings.v1')) return
    const defaults = { language: 'fr', guideSeen: true, voice: false, beep: false, vibrate: false }
    localStorage.setItem('repcount.settings.v1', JSON.stringify({ ...defaults, ...s }))
  }, settings)
}

test.describe('RepCount', () => {
  test('opens on the home screen in French', async ({ page }) => {
    await page.goto('./')
    await expect(page).toHaveTitle('RepCount')
    await expect(page.getByRole('heading', { name: "Aujourd'hui" })).toBeVisible()
    for (const name of ['Pompes', 'Abdos', 'Tractions', 'Jumping jacks']) {
      await expect(page.getByText(name, { exact: true })).toBeVisible()
    }
    await expect(page.getByText(/Première fois/)).toBeVisible()
  })

  test('is installable: manifest and icons are served', async ({ page, request }) => {
    await page.goto('./')
    const href = await page.locator('link[rel="manifest"]').getAttribute('href')
    expect(href).toBeTruthy()
    const manifest = await (await request.get(new URL(href!, page.url()).toString())).json()
    expect(manifest).toMatchObject({ name: 'RepCount', display: 'standalone' })
    for (const icon of manifest.icons as { src: string }[]) {
      const res = await request.get(new URL(icon.src, page.url()).toString())
      expect(res.ok(), icon.src).toBe(true)
    }
  })

  test('navigates between tabs and switches to English', async ({ page }) => {
    await presetSettings(page, {})
    await page.goto('./')
    await page.getByRole('button', { name: /Réglages/ }).click()
    await expect(page).toHaveURL(/#\/settings$/)
    await page.getByLabel('Langue').selectOption('en')
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible() // persisted
    await page.getByRole('button', { name: /Guide/ }).click()
    await expect(page.getByRole('heading', { name: 'Setup guide' })).toBeVisible()
  })

  test('runs the real pose model on the camera feed and completes a set', async ({ page }) => {
    await presetSettings(page, { countdown: 0 })
    await page.goto('./#/session/pushup')
    // The model is loaded and the camera runs once the start button is enabled.
    const start = page.getByRole('button', { name: /Démarrer quand même|Je suis en place/ })
    await expect(start).toBeEnabled({ timeout: 60_000 })
    // Chrome's fake camera shows a test pattern: nobody is detected.
    await expect(page.getByText('Personne n’est encore détecté')).toBeVisible()
    await expect(page.getByText(/IA locale/)).toHaveCount(0)
    await start.click()
    await expect(page.getByTestId('rep-count')).toHaveText('0')
    await expect(page.getByText(/IA locale · \d+ i\/s/)).toBeVisible()
    await page.getByRole('button', { name: 'Terminer la série' }).click()
    await expect(page.getByTestId('summary-reps')).toHaveText('0')
    await page.getByRole('button', { name: 'Terminer la séance' }).click()
    await expect(page.getByRole('heading', { name: "Aujourd'hui" })).toBeVisible()
  })

  test('works offline, including the AI model', async ({ page, context }) => {
    await presetSettings(page, { countdown: 0 })
    await page.goto('./')
    await waitForServiceWorker(page)
    await expect(page.getByText('Prêt hors ligne')).toBeVisible()

    await context.setOffline(true)
    await page.reload()
    await expect(page.getByRole('heading', { name: "Aujourd'hui" })).toBeVisible()
    await page.getByRole('button', { name: /Démarrer : Pompes/ }).click()
    await expect(page.getByRole('button', { name: /Démarrer quand même|Je suis en place/ })).toBeEnabled({
      timeout: 60_000,
    })
    await expect(page.getByRole('alert')).toHaveCount(0)
    await context.setOffline(false)
  })

  test('invites the user to install the app and opens the native dialog', async ({ page }) => {
    await presetSettings(page, {})
    await page.goto('./')
    // Headless Chrome never decides on its own that the app is installable:
    // simulate the browser's beforeinstallprompt event.
    await page.evaluate(() => {
      const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
        prompt: async () => {
          ;(window as unknown as { promptShown: boolean }).promptShown = true
        },
        userChoice: Promise.resolve({ outcome: 'accepted' }),
      })
      window.dispatchEvent(event)
    })
    await expect(page.getByRole('heading', { name: 'Installer RepCount' })).toBeVisible()
    await page.getByRole('button', { name: 'Installer', exact: true }).click()
    expect(await page.evaluate(() => (window as unknown as { promptShown?: boolean }).promptShown)).toBe(true)
    await expect(page.getByRole('heading', { name: 'Installer RepCount' })).toHaveCount(0)
  })

  test('opens the jumping jacks workout with the real model', async ({ page }) => {
    await presetSettings(page, { countdown: 0 })
    await page.goto('./')
    await page.getByRole('button', { name: /Démarrer : Jumping jacks/ }).click()
    await expect(page.getByText(/à environ 3 m face à toi/)).toBeVisible()
    await expect(page.getByRole('button', { name: /Démarrer quand même|Je suis en place/ })).toBeEnabled({
      timeout: 60_000,
    })
  })

  test('times a street workout hold with the real model', async ({ page }) => {
    await presetSettings(page, { countdown: 0 })
    await page.goto('./')
    await expect(page.getByRole('heading', { name: 'Street workout' })).toBeVisible()
    await page.getByRole('button', { name: /Démarrer : L-sit/ }).click()
    await expect(page).toHaveURL(/#\/session\/lsit$/)
    const start = page.getByRole('button', { name: /Démarrer quand même|Je suis en place/ })
    await expect(start).toBeEnabled({ timeout: 60_000 })
    await start.click()
    // Nobody is on the fake camera: the clock stays at zero, and the set
    // ends with an empty summary that is not saved.
    await expect(page.getByTestId('hold-status')).toHaveText('Mets-toi en position')
    await expect(page.getByTestId('hold-time')).toHaveText('0.0')
    await page.getByRole('button', { name: 'Terminer la série' }).click()
    await expect(page.getByTestId('summary-holds')).toHaveText('0')
    await page.getByRole('button', { name: 'Terminer la séance' }).click()
    await expect(page.getByTestId('today-lsit')).toHaveText('–')
  })

  test('offers the three planche stages', async ({ page }) => {
    await presetSettings(page, { countdown: 0 })
    await page.goto('./')
    for (const name of ['Planche tuck', 'Planche advanced tuck', 'Planche complète']) {
      await expect(page.getByText(name, { exact: true })).toBeVisible()
    }
    await page.getByRole('button', { name: /Démarrer : Planche advanced tuck/ }).click()
    await expect(page).toHaveURL(/#\/session\/advtuckplanche$/)
    await expect(page.getByText(/hanches, genoux et pieds/)).toBeVisible()
    await expect(page.getByRole('button', { name: /Démarrer quand même|Je suis en place/ })).toBeEnabled({
      timeout: 60_000,
    })
  })

  test('imports a history file and shows it', async ({ page }) => {
    await presetSettings(page, {})
    await page.goto('./#/history')
    await expect(page.getByText(/Aucune séance/)).toBeVisible()
    const now = Date.now()
    const file = {
      app: 'repcount',
      version: 1,
      sets: [
        { sessionId: 'e2e', exercise: 'pushup', date: now, reps: 21, rejected: 0, durationMs: 50_000, avgDepth: 84 },
        { sessionId: 'e2e', exercise: 'pushup', date: now + 1, reps: 21, rejected: 1, durationMs: 52_000, avgDepth: 86 },
      ],
    }
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Importer' }).click()
    await (await chooser).setFiles({ name: 'h.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
    await expect(page.getByText('2 séries importées.')).toBeVisible()
    await expect(page.getByText('2 × 21')).toBeVisible()
    await page.getByRole('button', { name: /Aujourd'hui/ }).click()
    await expect(page.getByTestId('today-pushup')).toHaveText('42')
  })

  test('bundles its fonts and keeps them offline', async ({ page, context }) => {
    await presetSettings(page, {})
    await page.goto('./')
    await waitForServiceWorker(page)
    await context.setOffline(true)
    await page.reload()
    await expect(page.getByRole('heading', { name: "Aujourd'hui" })).toBeVisible()
    const loaded = () =>
      page.evaluate(async () => {
        await document.fonts.ready
        return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replaceAll('"', ''))
      })
    await expect.poll(loaded).toEqual(expect.arrayContaining(['Barlow', 'Big Shoulders Display']))
    await context.setOffline(false)
  })

  test('creates a workout and plays it offline, without the camera', async ({ page, context }) => {
    await presetSettings(page, { countdown: 0 })
    await page.goto('./')
    await waitForServiceWorker(page)
    await context.setOffline(true)
    await page.reload()
    await page.getByRole('button', { name: 'Séances' }).click()
    await page.getByRole('button', { name: 'Créer une séance' }).click()
    await page.getByLabel('Nom').fill('Test')
    await page.getByRole('button', { name: 'Tours : moins' }).click()
    await page.getByRole('button', { name: 'Tours : moins' }).click()
    for (const exercise of ['Squats', 'Chaise contre un mur']) {
      await page.getByRole('button', { name: 'Ajouter un exercice' }).click()
      await page.getByRole('button', { name: `Ajouter : ${exercise}`, exact: true }).click()
    }
    await page.getByLabel('Durée (s)', { exact: true }).fill('5')
    await page.getByRole('button', { name: /^Enregistrer/ }).click()
    await page.getByRole('button', { name: 'Commencer la séance' }).click()

    await expect(page.getByTestId('run-count')).toHaveText('15')
    await page.getByRole('button', { name: 'Fait' }).click()
    await expect(page.getByText(/Ensuite : Chaise contre un mur/)).toBeVisible()
    await page.getByRole('button', { name: 'Passer la pause' }).click()
    await expect(page.getByRole('heading', { name: 'Séance terminée' })).toBeVisible() // after 5 s
    await expect(page.getByTestId('run-done')).toHaveText('2')
    await page.getByRole('button', { name: 'Revenir aux séances' }).click()
    await expect(page.getByRole('heading', { name: 'Test' })).toBeVisible()
    await page.goto('./#/history')
    await expect(page.getByTestId('workout-logs')).toContainText('2/2 exercices')
    await context.setOffline(false)
  })

  test("the phone's back button closes the exercise picker and keeps the draft", async ({ page }) => {
    await presetSettings(page, {})
    await page.goto('./#/workouts')
    await page.getByRole('button', { name: 'Créer une séance' }).click()
    await page.getByLabel('Nom').fill('Brouillon')
    await page.getByRole('button', { name: 'Ajouter un exercice' }).click()
    await expect(page.getByRole('searchbox')).toBeVisible()
    await page.goBack()
    await expect(page.getByLabel('Nom')).toHaveValue('Brouillon')
    await page.goBack()
    await expect(page.getByRole('heading', { name: 'Séances', exact: true, level: 1 })).toBeVisible()
  })

  test('hands the steps it recognises over to the camera', async ({ page }) => {
    await presetSettings(page, { countdown: 0, presetCamera: true })
    await page.goto('./#/workouts/preset-upper-intermediate/run')
    await expect(page.getByRole('button', { name: /Démarrer quand même/ })).toBeEnabled({ timeout: 60_000 })
    await page.getByRole('button', { name: /Démarrer quand même/ }).click()
    await expect(page.getByTestId('rep-count')).toHaveText('0')
    await expect(page.getByText('Objectif 12')).toBeVisible()
    await page.getByRole('button', { name: 'Terminer la série' }).click()
    await expect(page.getByText(/Ensuite : Rowing australien/)).toBeVisible()
  })

  // The phone may stand upright, be small, or lie on its side for push-ups.
  for (const [name, width, height] of [
    ['Galaxy A56', 412, 892],
    ['small phone', 360, 640],
    ['landscape', 892, 412],
  ] as const) {
    test(`shows the whole count and the buttons during a set: ${name}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await presetSettings(page, { countdown: 0 })
      for (const [activity, counter] of [
        ['pushup', 'rep-count'],
        ['advtuckplanche', 'hold-time'],
      ]) {
        await page.goto(`./#/session/${activity}`)
        const start = page.getByRole('button', { name: /Démarrer quand même|Je suis en place/ })
        await expect(start).toBeEnabled({ timeout: 60_000 })
        await expect(start).toBeInViewport({ ratio: 1 })
        await start.click()
        await expect(page.getByTestId(counter)).toBeInViewport({ ratio: 1 })
        await expect(page.getByRole('button', { name: 'Terminer la série' })).toBeInViewport({ ratio: 1 })
        // Enough of the camera must stay visible above (or beside) the bib.
        const stage = await page.locator('.stage').boundingBox()
        expect(stage!.height).toBeGreaterThan(120)
      }
    })

    test(`shows the whole clock and the buttons during a workout: ${name}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await presetSettings(page, { countdown: 0 })
      const checkLayout = async () => {
        await expect(page.getByTestId('run-count')).toBeInViewport({ ratio: 1 })
        await expect(page.locator('.run-instruction')).toBeInViewport({ ratio: 1 })
        for (const button of await page.locator('.row2 button').all()) await expect(button).toBeInViewport({ ratio: 1 })
        const figure = await page.locator('.stage .figure').boundingBox()
        expect(figure!.height).toBeGreaterThan(120)
        const overflow = await page.evaluate(() => {
          const count = document.querySelector('[data-testid="run-count"]')!
          return count.scrollWidth - count.clientWidth
        })
        expect(overflow).toBeLessThanOrEqual(0)
      }
      await page.goto('./#/workouts/preset-legs-intermediate/run')
      await checkLayout()
      await page.getByRole('button', { name: 'Fait' }).click()
      // A long rest shows the widest clock, "1:00" and more.
      for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Ajouter 15 s' }).click()
      await expect(page.getByTestId('run-count')).toHaveText(/^1:/)
      await checkLayout()
    })

    test(`never scrolls sideways: ${name}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await presetSettings(page, {})
      for (const route of ['workouts', 'workouts/preset-upper-advanced', 'workouts/preset-upper-advanced/edit', 'library', 'library/deadlift1']) {
        await page.goto(`./#/${route}`)
        await expect(page.locator('h1')).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), route).toBeLessThanOrEqual(0)
      }
    })
  }
})
