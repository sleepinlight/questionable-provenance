# 106: museum 1's artist is no longer confused with the Forger

Built: museum 1's target, Quiet Arithmetic No. 4, was by "Odile
Marchetti-Vance", and the Forger is Odile Vance, so players read them as the
same person. The artist is now "Ines Marchetti", sharing no name with any crew
member. The Forger keeps her name, which SPEC.md section 8 fixes.

Proof: one line in `src/sim/museums/museum-1.txt`; no test, replay or tool
names the artist. The museum still parses and the heist screen header shows
the new name. Unit tests, build and a 500-heist fuzz are clean.

Surprise: none. Generated artists (`src/art/words.ts`) can still pick the
first name Odile; that is a separate question for the generator.
