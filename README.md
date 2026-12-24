# RepCount

**Count push-ups, sit-ups, pull-ups and jumping jacks, and time street workout holds, with your phone camera.**
An on-device neural network follows your body, a small state machine counts
your reps (or times your holds), and everything works offline once the app is installed.

**Live app:** https://tartexfumex.github.io/repcount/

[![CI](https://github.com/TartexFumex/repcount/actions/workflows/ci.yml/badge.svg)](https://github.com/TartexFumex/repcount/actions/workflows/ci.yml)

- 🇫🇷 / 🇬🇧 French and English interface (follows the phone language, can be changed in the settings)
- Video never leaves the phone and is never recorded
- Installable Progressive Web App, works in airplane mode
- Spoken count, beeps and vibration, so you never have to look at the screen; the voice also says why a rep is rejected
- A set ends by itself when you stop, so you do not have to reach for the phone
- Custom workouts: chain exercises in reps or time with rests, with or without the camera, or start from 13 ready-made
  workouts sorted by level and part of the body
- Library of 54 exercises, each with an animated demonstration that works offline
- Invites you to install it: native install dialog on Android/Chrome, step-by-step hint on iPhone

## How it works

```
camera ──▶ MediaPipe Pose Landmarker ──▶ joint angle ──▶ One Euro filter ──▶ hysteresis state machine ──▶ +1
(getUserMedia)  (33 body landmarks, GPU)   (elbow / hip)    (removes jitter)     (rest ⇄ peak, 2 thresholds)
```

1. **Pose estimation.** [MediaPipe Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker)
   (the "lite" model by default) detects 33 landmarks on each video frame, on the GPU (WebGL)
   with an automatic CPU (WASM) fallback.
2. **One signal per exercise.** Each exercise turns the landmarks into one angle that is high at rest and low at the
   hardest point of the movement:

   | Exercise  | Camera                 | Signal                                   | Extra checks                                  |
   |-----------|------------------------|------------------------------------------|-----------------------------------------------|
   | Push-ups  | Side view, ~2 m        | Elbow angle (shoulder–elbow–wrist)       | Straight body (shoulder–hip–ankle angle)      |
   | Sit-ups   | Side view, ~1.5 m      | Hip angle (shoulder–hip–knee)            | –                                             |
   | Pull-ups  | Front view, 2–3 m      | Elbow angle, both arms                   | Nose must reach the height of the hands (bar) |
   | Jumping jacks | Front view, ~3 m   | 180° − arm elevation (hip–shoulder–wrist) | Feet apart at the top (ankle spread in hip widths) |

3. **Smoothing.** A [One Euro filter](https://gery.casiez.net/1euro/) removes landmark jitter without adding lag on
   fast movements.
4. **Counting.** A rep counts only when the signal goes **below** a "peak" threshold and comes **back above** a "rest"
   threshold. The dead zone between both thresholds makes double counts impossible. Shallow reps, bad posture and
   reps that are too fast are reported as rejected, with the reason, on the summary screen.
   Bad posture must last 0.2 s in a row to reject a rep, so a misplaced joint on a frame or two is ignored.
   Thresholds depend on the "Range of motion required" setting (easy / normal / strict).

5. **End of the set.** `IdleWatch` (`src/lib/idleWatch.ts`) ends a set 10 s after the last counted rep or hold (setting,
   0 = never), with a beep on each of the last 3 seconds. The set is then saved as it was at that last rep: its duration
   and rejected attempts do not include standing up and walking to the phone.

### Street workout holds (timed)

Static holds are **timed instead of counted**. On every frame, each hold checks a short list of body criteria; the
clock runs only while all of them are met, and the list is shown live so you know what to fix.

| Hold        | Camera            | Criteria                                                                       |
|-------------|-------------------|--------------------------------------------------------------------------------|
| L-sit       | Side view, ~2 m   | Torso upright, legs horizontal and straight, arms straight, hands below shoulders |
| Handstand   | Side view, 2–3 m  | Upside down, body vertical and straight, arms straight                          |
| Front lever | Side view, 2–3 m  | Body horizontal and straight, arms straight, hands above shoulders (bar)        |
| Human flag  | Front view, 3–4 m | Body horizontal and straight, both arms straight, one hand above / one below    |
| Tuck planche | Side view, ~2 m  | Back horizontal (±30°), knees tucked, feet off the floor, arms straight, hands below |
| Advanced tuck planche | Side view, ~2 m | Flat back (±20°), hips open (thighs at least ~90° from the back), knees bent, feet off the floor, arms straight |
| Full planche | Side view, 2–3 m | Body horizontal and straight (a push-up plank slopes and is rejected), arms straight, hands below |

The `HoldTimer` (`src/lib/holdTimer.ts`) starts a hold after 0.5 s in position (so passing through the position does
not count), backdates it to the first frame, tolerates detection losses up to 0.4 s and discards holds under 1 s.
Pausing, or leaving the app for more than a second, ends the hold in progress: that time is never counted.
A set stores the number of holds and the best one; the target hold time (30 s by default) is a setting.
Angle tolerances scale with the same easy / normal / strict setting.
The three planche stages are separate activities, so each one keeps its own history and record; holding a harder
advanced tuck while "tuck" is selected still counts.

### Custom workouts

A workout (`src/lib/workouts.ts`) is a list of steps, each one in reps or in seconds and followed by a rest, repeated for
a number of rounds. `src/lib/workoutRun.ts` plays it, one tick per second.

- **With the camera on**, the steps it understands (the 4 counted exercises in reps, the 7 holds in seconds) open the
  usual camera screen, which starts by itself once you are framed and ends at the target. They are saved as normal sets.
- **Every other step** shows the demonstration with a clock, or with the reps to do and a "Done" button.
- A finished or interrupted workout is logged in the history. Reps that were only declared are not mixed with the
  counted ones: they change neither the records nor the weekly total.

The demonstrations (`src/lib/moves.ts`) are key frames of the illustrated athlete, blended on the fly, with inverse
kinematics to keep hands and feet planted. No video file is shipped: the page of an exercise links to a YouTube search
instead. To add an exercise: its data in `src/lib/library.ts`, its key frames in `src/lib/moves.ts`, its name in both
catalogues; the tests check that it stays in the picture, loops smoothly and never stretches a limb.

## Tech stack

| Area            | Choice                                                                 |
|-----------------|------------------------------------------------------------------------|
| UI              | React 19 + TypeScript (strict), built with Vite                        |
| Routing         | Hash routes (`#/history`): GitHub Pages cannot rewrite URLs            |
| Neural network  | `@mediapipe/tasks-vision` Pose Landmarker, served by the app itself    |
| Storage         | IndexedDB through Dexie (history, custom workouts), localStorage (settings)             |
| PWA             | `vite-plugin-pwa` (Workbox): manifest, precached app + model + WASM    |
| i18n            | Small typed layer (`src/i18n`), French and English catalogues           |
| Tests           | Vitest + Testing Library (jsdom) + Playwright                           |
| Lint            | oxlint                                                                  |
| CI / hosting    | GitHub Actions → GitHub Pages                                           |

### Offline mode

The MediaPipe WASM runtime (copied from `node_modules` by `scripts/copy-mediapipe-wasm.mjs`) and the pose model
(`public/models/`) are served from the app's own origin instead of a CDN, so the service worker precaches them on the
first visit (about 21 MB). The heavier "full" model is only downloaded if selected in the settings, then cached.

## Project structure

```
src/
  lib/                 Pure logic, no React (fully unit-tested)
    exercises/         Push-up, sit-up, pull-up and jumping jack definitions
    holds/             Street workout holds: criteria and the hold definitions (incl. planche stages)
    holdTimer.ts       Times a hold from a per-frame "in position" flag
    holdEngine.ts      Hold definition + timer, called on every frame
    activities.ts      Exercises and holds together (ids, time formatting)
    library.ts         Exercise library: part of the body, unit, equipment
    moves.ts           Animated demonstrations of the library
    workouts.ts        Custom and ready-made workouts: data, validation, duration
    workoutRun.ts      Reducer that plays a workout (ready → work → rest → done)
    install.ts         When to show the "install the app" invitation
    repCounter.ts      Hysteresis state machine
    setEngine.ts       Exercise + filter + counter, called on every frame
    idleWatch.ts       Ends a set by itself after some inactivity
    sessionFlow.ts     Reducer of the workout screen (setup → countdown → set → summary → rest)
    oneEuroFilter.ts   Signal smoothing
    pose.ts            MediaPipe loader (GPU with CPU fallback, cached per model)
    db.ts history.ts   IndexedDB history, export/import, aggregations
    settings.ts        Validated settings
  hooks/               React hooks (camera, model, frame loop, settings, routing, PWA)
  screens/             Home, Session (counted set), HoldSession (timed holds), Workouts, WorkoutDetail,
                       WorkoutEditor, WorkoutRun, Library, History, Settings, Guide
  components/          Tab bar, set summary, update banner, icons, athlete illustrations
  i18n/                en.ts (reference) and fr.ts catalogues
  test/                Test helpers: synthetic pose generators, render helper
e2e/                   Playwright end-to-end tests
```

## Development

Requires Node.js 22+.

```bash
npm install
npm run dev            # http://localhost:5173/repcount/
```

The camera only works on `localhost` or over HTTPS. To test on a phone on the same network, use
`npm run dev -- --host` and open the URL through an HTTPS tunnel, or deploy to GitHub Pages.

| Command                 | What it does                                                       |
|-------------------------|--------------------------------------------------------------------|
| `npm run lint`          | oxlint, warnings are errors                                        |
| `npm run typecheck`     | TypeScript on the app, the tests and the e2e tests                 |
| `npm test`              | All unit, component and integration tests (Vitest)                 |
| `npm run test:coverage` | Same, with coverage thresholds (90 % lines, 85 % branches)         |
| `npm run test:e2e`      | Playwright on the production build, fake camera, real model        |
| `npm run build`         | Production build in `dist/`                                        |

For the end-to-end tests, install a browser once with `npx playwright install chromium`, or reuse an installed Chrome:
`PLAYWRIGHT_CHROME=/usr/bin/google-chrome npm run test:e2e`.

## Tests

Automated tests are a first-class part of the project: **every change must come with tests**, and the CI blocks the
deployment if anything fails.

- **Unit tests** (`src/lib/**/*.test.ts`): geometry, filter, state machine (including 100 random noise seeds),
  every exercise measured on **synthetic poses** built at exact angles (`src/test/poses.ts`), whole sets simulated
  frame by frame, session flow, settings validation, history aggregation, export/import, i18n catalogues
  (same keys and placeholders in both languages).
- **Component and integration tests** (`*.test.tsx`, jsdom): every screen, plus the full workout screen with a fake
  camera and a fake neural network "doing" push-ups: reps are counted live, the summary is shown and the set is saved
  in IndexedDB. Same for the timed screen, with a fake person going in and out of an L-sit.
- **Hold tests**: every hold is checked on synthetic poses (perfect form, then each criterion broken one at a time,
  borderline cases per strictness, landmark noise, no confusion between side-view holds), plus the timer
  (confirmation, grace period, minimum hold, best / total).
- **End-to-end tests** (`e2e/`, Playwright): the production build in a phone-sized Chromium with Chrome's fake camera.
  The real MediaPipe model runs on the video stream, the real service worker is installed, and the app is then
  reloaded **offline** to check that the app and the model still work.

## Continuous integration and deployment

`.github/workflows/ci.yml` runs on every push and pull request:

1. **Lint and type check**
2. **Unit and integration tests** with coverage thresholds (report uploaded as an artifact)
3. **End-to-end tests** (Playwright report uploaded on failure)
4. On `main` only, if all of the above pass: **build and deploy to GitHub Pages**

GitHub Pages must be set to *Source: GitHub Actions* in the repository settings (Settings → Pages).

## Privacy

RepCount has no server. The camera stream is processed in the browser and is never stored or sent. The workout
history lives in the browser's IndexedDB on the phone and can be exported as JSON from the History screen.

## License

[MIT](LICENSE). The bundled fonts, Barlow and Big Shoulders Display, are under the SIL Open Font License 1.1.
