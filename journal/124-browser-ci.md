Built: the 24 Playwright tests now run in CI. One reusable workflow, `.github/workflows/browser-tests.yml`,
installs the Chromium headless shell, runs `npx playwright test`, and uploads `screenshots/`, `test-results/`
and `playwright-report/` when a test fails. The pull request checks call it as a `browser` job beside `check`,
so it adds no wait to the slower fun step. The deploy calls it beside `build`, and the deploy job waits on both:
a failing browser test now stops a broken main from being published (Chaya chose this over a run that only reports).
Proved: the full suite passes locally in 1m33s; one deliberately broken assertion in `tests/title.spec.ts` (a wrong
heading name) fails the run with exit code 1; actionlint passes on all three workflows; the PR run is linked in the PR.
Surprised: the tests compare no images, they only save screenshots, so the few pixels the 3D view varies between
runs cannot make the check flaky. The architecture doc still counts 16 browser tests; main has 24.
Not done: the failure path (artifact upload) was exercised only locally, not by a failing CI run.
