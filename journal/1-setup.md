# 1: Project setup and deploy

- Built: Vite + strict TypeScript + Vitest + Playwright, the section 9 folders with placeholder index files, a page that fills a canvas with the sheet navy (#12264a) and shows the title, AGENTS.md, and a GitHub Pages workflow.
- Deploy: `.github/workflows/deploy.yml` runs tests, builds and publishes on every push to main. `vite.config.ts` sets the base path from `GITHUB_REPOSITORY`, so the build works under any account; an `<owner>.github.io` repo gets `/`.
- Proved: `npm test` runs (no unit tests yet, `passWithNoTests`). `npm run build` passes strict type checks. A build with `GITHUB_REPOSITORY=sleepinlight/questionable-provenance` emits asset paths under `/questionable-provenance/`. `tests/title.spec.ts` checks the title is visible and the canvas centre pixel is the sheet navy.
- Surprised: the Amp GitHub app token gets 403 on issue labels, assignees and the Pages settings API, so the issue was not claimed and Pages must be switched to "GitHub Actions" by hand in the repo settings.
- Not finished: the deployed URL is not live until this PR merges and Pages is enabled. The labels already existed.
