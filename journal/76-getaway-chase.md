# 76: the getaway chase

Built the getaway chase as the police ending, behind the run game's own feature switch (off by default, on with `?minigames=on&minigame-run=on`). With the switch off a new heist plays exactly as main: the police arriving loses it. With it on, the rules start the heist with `chase`, and when the police arrive with the piece's holder within 6 steps of the van, the heist enters the new `getaway` status. Each thief in range then plays "Run for the van" once, the holder last. A clean run reaches the van, and a stumble (one fumble, `Challenge.once`) is an arrest. A win by the chase scores 300 less. Replays record the switch as `g` after the crew.

Proof: rules tests for who runs, a made and a missed run, the score, and both endings; two recorded chase replays, which also lose to the police with the chase off; a fuzz invariant for the getaway; a clean 5,000-heist fuzz on a small getaway yard (134 getaways, every one ended) and on museum 1; Playwright plays both runs with the game's solver, shows the same sprint gives the same course, and shows a stumble arrests with no retry.

Surprises: the random bot could pick "end turn" when no knock was offered, which the getaway exposed. On this orb the 3D view slows timers by more than half a second, so the timed solver plays in the flat view.

Not done: the chase row in the fun report has no range yet; playtests should set one. Nobody has played the run on a MacBook yet, which is needed before the switch turns on.
