# Agent rules for Questionable Provenance

SPEC.md is the source of truth; if you need to deviate, say so in your report and do not silently change the rules.

## How to pick up work

Before planning or writing code, follow the `writing-code` skill
(`.agents/skills/writing-code/SKILL.md`): it says which folder owns each decision.

1. You are given one GitHub issue. Read it, SPEC.md and this file before anything
   else. Do not start work that has no issue.
2. If the issue lists dependencies that are not closed, stop and say so.
3. Claim it: assign the issue to yourself and add the label "in progress"
   (`gh issue edit <n> --add-assignee @me --add-label "in progress"`). If it is
   already claimed, stop and say so.
4. Work on a branch named `issue-<n>-<short-name>`, cut from the latest main.
5. Edit only the folders the issue says you own. If you need a change outside them,
   or a change to a shared type or interface, stop and ask; do not make it yourself.
6. Stay inside the issue, but do it right the first time: if the right fix for the
   issue is bigger than the narrow one, make it in this pull request instead of
   filing a follow-up issue. Unrelated work you notice goes in a new issue.
7. Before you finish, merge the latest main into your branch and rerun the tests
   and the fuzz.
8. Write `journal/<n>-<short-name>.md`, 5 to 15 lines: what you built, how you
   proved it, what surprised you, what you did not finish. Never edit another
   issue's journal file.
9. Push the branch and open a pull request whose description starts with
   "Closes #<n>" and contains the evidence the issue asks for. Do not merge it.
10. If you cannot run `gh`, skip the issue edits, do everything else, and say so
    in your report.

## Commands

- `npm install` once, then `npm run dev` for a local server.
- `npm test` runs the Vitest unit tests (`*.test.ts` under `src/` and `tools/`).
- `npm run build` type-checks with strict TypeScript and builds to `dist/`.
- `npm run screenshots` builds, serves and runs the Playwright scripts in `tests/`,
  which save images to `screenshots/`. Run `npx playwright install chromium` first.
- Every push to `main` builds, tests and publishes to GitHub Pages
  (`.github/workflows/deploy.yml`). The base path comes from the repository name.

## Stack

TypeScript (strict), Vite, three.js for the heist view, HTML and CSS for all
interface, Canvas 2D for generated artwork and the sheet texture, GSAP for tweens,
ZzFX for sound, Vitest, Playwright. No game engine and no UI framework. No accounts,
no backend and no network calls: the game is a static page.

## The simulation is pure

`src/sim/` holds the rules only:

- No DOM, no `Math.random`, no `Date` or timers, no imports from outside `src/sim/`.
- One entry point: `step(state, action)` returns the new state and a list of events.
- State is plain serializable data. Randomness comes from a seeded generator stored
  in state, so the same seed and actions always give the same result.
- Views and interface consume state and events and never change state.
- One function in `src/sim` returns the player's view of a state (SPEC.md 3.10).
  Every renderer and preview uses it.

## One file per mechanic

Each thief and each obstacle is its own file in `src/sim/mechanics/`, registered
with the core. Adding a mechanic must not need an edit to core files, so parallel
agents never edit the same file. A new obstacle fills in its row of the table in
SPEC.md section 5 before it is built.

## All numbers in tuning.ts

Every number from SPEC.md sections 3 and 4 (move ranges, AP, cone sizes, noise radii,
the night clock, the police countdown, score constants) lives in
`src/sim/tuning.ts`. No magic numbers in mechanics, the generator or the bots.

## Folders

| Folder | Holds |
|---|---|
| `src/sim/` | Rules only. |
| `src/sim/mechanics/` | One file per obstacle and per thief. |
| `src/sim/tuning.ts` | Every number in sections 3 and 4. |
| `src/gen/` | Museum generator and viability check. |
| `src/bots/` | Replay bot, search bot, random bot. |
| `src/render2d/` | The flat top-down view. |
| `src/render3d/` | The three.js view. |
| `src/board-view.ts` | The interface both views implement. |
| `src/ui/` | Input, screens, sound. |
| `src/look/` | Colours, motion and panel sizes shared by the interface and both views. |
| `tools/` | Command line tools. |
| `tests/` | Playwright scripts. |
| `journal/` | One note per finished issue. |

## Definition of done (SPEC.md section 10)

A task is done when its tests pass, the fuzz run is clean, and your report includes
the evidence below that applies to it:

- **Determinism test:** the same seed and action list always produce the same final
  state hash.
- **Random-bot fuzz:** thousands of random heists with invariants checked every step
  (no thief in a wall, AP never negative, no exception, every heist ends).
- **Replays:** any heist exports as seed, crew and action list in one string, and
  loads from the URL. Every bug report includes one.
- **Text rendering:** a museum or state printed as characters in the terminal.
- **Tournament report:** win rate and median turns per trio across a few hundred
  generated museums, flagging any trio above 80 percent or below 10 percent.
- **Screenshot review:** capture each screen at fixed seeds, read the images against
  SPEC.md section 8, and list what you fixed.

## Content

Every artwork and artist is invented. No real works and no imitations of them. No
emoji, stock UI kits, gradient buttons, generated bitmap art, or placeholder text in
the shipped build.
