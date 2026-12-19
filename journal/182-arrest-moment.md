# 182: the arrest moment in the 3D view

Built: the 3D view plays an arrest instead of dropping the thief when the step's final view is drawn. The catching guard stops on the first tile next to the thief, both turn to face each other, the thief puts their hands up and the camera eases in, and a paper card stamped "Arrested!" names them ("The Forger has been removed from play."). After a hold the figure folds down into the sheet, the card fades and the camera eases back out; only then does the guard walk on. The police take everyone outside the van at once under one card that names them all. Space or a click still skips it.

Proved: a browser test plays museum 1 to the turn g1 catches the Forger and checks the card names her while the screen is still busy, then that it is gone and the top bar says "Arrested: Forger" once the step ends. Screenshots at 1512x945 for the guard arrest and the police ending; unit tests, build and a 500-heist fuzz are clean.

Surprised by: a hunting guard arrests from the tile next to the thief and then keeps walking into the tile the thief left, so a beat added after the walk would have shown the guard walking through the thief. The view splits the guard's walk at the arrest instead.

Not done: the event does not say which tile the guard arrested from, so the view picks the first tile of its walk next to the thief; that is right when the guard walks up to the thief, which is how a hunt goes. The guard vanishing afterwards is about what the crew can still see and belongs to "Remembered rooms stay visible". The heist screen updates the top bar, log and lost banner before the animation plays, as it does for every step.
