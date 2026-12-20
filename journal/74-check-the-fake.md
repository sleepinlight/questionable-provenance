# #74 Check the fake

Built the Forger's mini-game in `src/ui/minigames/fake.ts`, on the overlay from #71 (PR #205), behind the master flag and its own `?minigame-fake=` switch. The museum's target is drawn twice with `makeArtwork`; the fake gets three differences painted in the piece's own colours, placed from the challenge seed in a 5 by 4 grid with no two next to each other. A click on either picture finds one; arrow keys and Space play it from the keyboard. A miss holds the next click back for 0.7 s, so clicking everywhere is slower than looking. Each fumble adds 2 s and widens the hit, up to two.

The sim side was already done in #70: the swap's challenge is played on the target's case, so it is wired exactly when the frame is.

Proof: a unit test that every seed and level gives three separate differences; Playwright cases for the flag off, the game's own switch off, the same puzzle twice and a solver win on museums 1 and 2, every museum's piece solved at all three levels through the heist's test hook (with a seed drawing the same pictures after a reload), a miss, and three fumbles tripping the wired case (`Fswap.f3`). Recording of a swap with two fumbles. Fun review caught that a click on an already found difference counted as a miss; fixed.

Surprised by: the overlay's first API had no click positions; #71 added `press(t, at)`, `key`, a point solver and `target` on request.

Not done: levels 1 and 3 have no preset using them until #75. Easy allows 12 s, past SPEC 3.11's "2 to 10 seconds"; logged for Andy. Nobody has played it on a MacBook yet.
