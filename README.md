# Questionable Provenance

A turn-based heist game for the browser. You case a museum, pick three thieves from a crew of six, and steal one artwork without tripping the alarm. If the alarm does go off, you have a few turns to get the piece back to the van before the police arrive.

Built for a one-day game jam, with AI coding agents doing most of the work.

## Status

Not playable yet. The repo holds the spec and an art-style mockup. The work is split into issues, and nothing has been built.

## The game in brief

- **Pick three of six.** Muscle, Safecracker, Forger, Hacker, Acrobat and Grifter each solve different problems, and each has a cost. No trio can do everything.
- **Every museum has more than one way through.** A locked service door, a watched front entrance and a skylight suit different crews.
- **Turn-based and fair.** Each thief gets two actions per turn, then the guards, cameras and lasers move. Anything you can see shows where it will be next turn. Surprises come only from what you have not scouted.
- **Evidence matters.** Guards react to an empty frame, a forced door or a colleague on the floor, not only to seeing you.
- **A new museum every day.** Museums are generated from a seed and checked so that several different crews can beat each one.

The full rules are in [SPEC.md](SPEC.md).

## Look

The museum is a navy blueprint that rises into a paper model as the crew explores it. Open [reference/art-style-mockup.html](reference/art-style-mockup.html) through a local web server to see the direction. It is a static scene, not the game.

## How the work is organized

- [SPEC.md](SPEC.md) is the source of truth for rules, look and architecture.
- [Issues](../../issues) are the list of work. Each one names what it depends on and which folders it owns.
- `AGENTS.md` (written by issue 1) holds the rules agents follow, including how to pick up an issue.
- `journal/` (created by issue 1) holds one short note per finished issue: what was built and how it was proved.

Each issue is done on its own branch and merged by pull request.

## Running it

```sh
npm install
npm run dev        # local server
npm test           # unit tests
npm run build      # type-check and build to dist/
```

Every push to `main` deploys to GitHub Pages. Commands for the bots arrive with issue 2B.

## Ground rules

- Every artwork and artist in the game is invented. No real works, and no imitations of them.
- No accounts, no backend and no network calls. The game is a static page.
