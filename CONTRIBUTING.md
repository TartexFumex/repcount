# Contributing

- Code, comments and documentation are written in **English**. User-facing text goes in
  `src/i18n/en.ts` **and** `src/i18n/fr.ts` (the tests fail if a key is missing in one of them).
- Comment the *why*: every module starts with a short explanation, every exported function has a doc comment.
- **Every change comes with automated tests.** Pure logic goes in `src/lib` with unit tests; screens get component
  tests; user flows that need a real browser get a Playwright test in `e2e/`.
- Before pushing: `npm run lint && npm run typecheck && npm run test:coverage && npm run test:e2e`.
  The CI runs the same commands and only deploys when all of them pass.
