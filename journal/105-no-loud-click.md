# 105: a click never runs a loud action

Built: the heist screen gave a tile's first action to the left click, sorting
quiet actions first. When a thief's only action on a tile was loud (the Muscle
at a closed case on main, the Acrobat with #93), a plain click smashed it.
Now a loud action is always a right click. A left click on that tile does
nothing and the click note says "Click: nothing. Loud actions take a
right-click." Loudness still comes from `actionChoices`, so the screen names no
action kind.

Proof: a Playwright test with a Muscle, Safecracker and Forger crew failed on
main ("Click: smash the case, loud.") and passes now: a left click leaves the
replay unchanged, a right click adds `Msmash.a8-14`. Checked by hand in the 3D
view too. Unit tests, build and a 500-heist fuzz are clean.

Surprise: the info card played no part. "Take selected" on the card is only
the detail strip; the card has never armed actions.

Not done: the 3D hover label sits over the figures it names, as it did before.
