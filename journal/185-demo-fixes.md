# #185, #188, #189: demo fixes

- #185: when the selected thief is arrested, the heist screen hands the card and marks to the next thief with AP left (or clears them), in `refresh`, so it covers end turns, travel and replays alike.
- #188: `tileAnswer` now names what the crew knows is in the way: the nearest known guard, night staff or fixture within one move whose absence would let a move end on the tile ("Laser line blocks Forger's way."). It asks the move rule on `knownState`, so it never names anything unseen.
- #189: the 3D evidence mark is a heavier outline drawn over walls, doors and figures (no depth test), as the overhead glyphs are.
- Proof: a unit test on museum 2's lit laser (fails on main with the old "out of reach" text), a Playwright test that ends the turn of the Muscle's arrest on museum 1 (fails on main: the card still shows Hollis Brack), and before and after 3D captures of the forced service door on museum 1.
- Surprise: museum 1 on main has no laser; the playtest saw it on #187's rebuilt museum 1, so the test uses museum 2's laser.
- Not done: tiles more than one move away still say "out of reach this move", even when a laser is what keeps the two-move outline short.
