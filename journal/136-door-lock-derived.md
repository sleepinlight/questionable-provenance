# 136: Electronic doors derive their lock from the hold

- Built: an electronic door stores only `resting`. `doorLocked(f)` in `electronic-door.ts` works out the lock now as `resting !== held(f)`, the way `laserCut` reads the hold since #100. `src/sim/index.ts` exports it, and both door drawings call it.
- `Held` in `terminal.ts` is now just `hacked`: `hold` and `letGo` set and clear it and know nothing about locks, so a new device never teaches the terminal its own fields.
- Proved no behaviour change: a scratch test played 800 random heists (400 in the Hacker test museum, 134 of them flipping the door; 400 in museum 1) before and after, logging every step's state hash with the old stored `locked` stripped and the door's lock. The logs were byte-identical. `npm test` and the build pass; the fuzz is clean on museum 1 (5,000 heists) and the Hacker test museum (3,000 heists, 615 overrides).
- Surprise: no hand-made museum has an electronic door, so the checked-in replays never touched this state.
- Not done: nothing left for this issue.
