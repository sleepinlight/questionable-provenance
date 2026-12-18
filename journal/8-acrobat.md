# 8: Acrobat, lasers, vents, climb points and skylights

- Built the Acrobat (`acrobat.ts`: move 5, no heavy loot, `crawl` and `climb` actions) and three obstacle files: `laser.ts` (lines lit and dark on a cycle, toggled in the security phase), `vent.ts` (ducts joining openings) and `skylight.ts` (a climb point on the grounds paired with the tile under its skylight).
- Her step-over is a capability, `acrobatic` on `ThiefDef`, the one core edit. The laser reads it through `thiefDef(mover.kind)`. Room features merged first (#91), so this PR wired them: rope and bench let her over, and a `STEP_OVER` table keeps glass (the display island `Q`) blocked, with display cases and tall features.
- A beam that lights under any other thief trips the alarm (new cause `laser`); entering a lit beam is refused, so that is the only way to be caught in one.
- Laser timing is drawn on the board: one pip per turn left in the phase, red while lit, ink while dark.
- Proof: `acrobat.test.ts` plays the `skylight` test museum (in `test-museums/`) to a ghost win by her route, and shows the front door gives a close look. The fuzz over museum 1 and on `skylight` came back clean. Random play never reached the climb point there, so a small lab museum in `bots.test.ts` fuzzes every Acrobat action and room feature next to the van.
- Surprise: nothing but the Safecracker and Forger opens a case quietly, so in a vault only she can reach, she has to smash it. Nobody sees or reaches the vault, so the alarm never starts, but it is the loud fallback.
- Review caught a shared laser material that one 3D view's teardown disposed for every view; each model owns its own now.
- Not done: the Hacker's switch-off sets `cut` on a line, which #7 owns. Crawling and climbing jump the piece instead of animating.
