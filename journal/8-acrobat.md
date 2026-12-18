# 8: Acrobat, lasers, vents, climb points and skylights

- Built the Acrobat (`acrobat.ts`: move 5, no heavy loot, `crawl` and `climb` actions) and three obstacle files: `laser.ts` (lines lit and dark on a cycle, toggled in the security phase), `vent.ts` (ducts joining openings) and `skylight.ts` (a climb point on the grounds paired with the tile under its skylight).
- Her step-over is a capability, `acrobatic` on `ThiefDef`, the one core edit. The laser reads it through `thiefDef(mover.kind)`. Room features (#88) can read it the same way in their `blocksMove`; glass (the display island `Q`, and display cases) stays blocked.
- A beam that lights under any other thief trips the alarm (new cause `laser`); entering a lit beam is refused, so that is the only way to be caught in one.
- Laser timing is drawn on the board: one pip per turn left in the phase, red while lit, ink while dark.
- Proof: `acrobat.test.ts` plays the new `skylight` museum to a ghost win by her route, and shows the front door gives a close look. The fuzz over museum 1 and 5,000 heists on `skylight` came back clean.
- Surprise: nothing but the Safecracker and Forger opens a case quietly, so in a vault only she can reach, she has to smash it. Nobody sees or reaches the vault, so the alarm never starts, but it is the loud fallback.
- Not done: the Hacker's switch-off sets `cut` on a line, which #7 owns. Crawling and climbing jump the piece instead of animating.
