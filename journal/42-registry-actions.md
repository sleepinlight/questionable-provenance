# 42: heist screen and flat view read actions and fixtures from the registry

Built: the heist screen no longer lists clickable actions or their labels. It offers every legal action of the selected thief that acts on a tile, quiet before loud, and builds the label from the registry and a dry run of `step()` (which is pure): the kind, what it acts on, the AP cost when not 1, and "loud" or, for a skill, "silent". The log describes mechanic events from their fields. The flat view draws each fixture kind from its own file in `src/render2d/fixtures/` (glob-loaded, like the mechanics) and animates mechanic events by their fields: a guard moved along a path, a thief acting at a tile, amber when a noise came from there. Following the #41 review, a click on a van tile the selected thief can move to now moves it rather than selecting the teammate there.

Proved: unit tests, build, 2,000-heist fuzz clean, fun report, all browser tests (the museum 1 win is still played by clicking pick, crack and take), plus a new browser test for the van click that fails without the change. Read the click notes on the locked door ("pick the door, 2 AP, silent") and the case ("crack the case, silent" / "smash the case, loud").

Surprised: a dry run gives loudness and the tile for free, so `ActionDef` needed no label field and `src/sim/` is untouched. The mechanic files register their looks from a file separate from the glob loader, or the eager glob runs them before the registry exists.

Not done: actions that walk a path (the Muscle's drag) are still not clickable; they need a route picker. Labels use the fixture's kind ("pick the door", not "pick the lock"). The 3D view's fixtures are #43.
