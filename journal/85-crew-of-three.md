# 85: Crew picker requires a full crew of three

- Built: the picker's start button now opens the heist only once every van seat is filled, three in museum 1 (SPEC section 4: pick 3 of 6). Below that it reads "Pick N more" and stays off. Andy chose this in the Space: "Let's always target it at 3."
- The crew size is a rule, so it lives in the sim: `CREW_SIZE = 3` in `tuning.ts` and `crewSize(museum)` in `museum.ts`, which caps it at the van's tiles. The picker reads `crewSize` (first pass counted van tiles; the architecture review moved it). Links that name a crew (`?crew=M`) still start smaller crews; whether `newState` should refuse them is Chaya's call.
- Proved: `tests/picker.spec.ts` checks the button stays off at two, starts the heist at three (`crew=SFM`), stops again when a thief is dropped, and carries `?view=2d`. Unit tests, build, fuzz and all browser tests pass.
- Not finished: with only the Muscle, Safecracker and Forger built, every heist from the picker uses that crew until #7 to #9 land, which Andy accepted. Hints about which crew fits a museum, and blocking an unwinnable crew, go to #11.
