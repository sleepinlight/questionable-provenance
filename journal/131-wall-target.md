# #131 Collection wall shows the stolen target's label

- Built: the debrief saves the museum target's title, artist, year and note
  with the acquisition (`label` on `Acquisition`), and the wall shows that
  label. The generator now only draws the image, which already matched on
  every screen. The target's note carries the medium, so the wall drops its
  separate medium line for these pieces (Andy's call).
- Old saves have no label and keep the generated one until that museum is won
  again, which replaces the entry (Andy's call). A malformed label is skipped
  like any unreadable entry.
- Proved: a Playwright test plays the last move of a museum-1 win with
  Muscle, Safecracker and Forger, then reads the wall. On main it fails with
  "Horizon, Pell Island"; with the fix it reads "Quiet Arithmetic No. 4,
  Ines Marchetti, 1971". Plus a unit test for the label in storage, `npm test`,
  `npm run build` and a clean 500-heist fuzz.
- Surprised: the debrief Playwright test failed on my first checkout because
  the Acrobat made four thieves; #119 fixed it on main meanwhile.
- Not finished: the frame shape still follows the generated kind, not the
  target's weight; they agree for museum 1.
