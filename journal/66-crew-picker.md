# 66: Crew picker before the heist

- Built: `src/ui/picker.ts` shows all six thieves before the heist with their portraits, names, taglines and move ranges from `src/crew/` and the tuning file. The player picks one to as many as the museum's van holds (Andy: "One to three thieves"), then starts the heist at `?seed=...&crew=...`, in the 3D view unless `?view=2d` was set. The title link and any `?seed=` link without a crew open it.
- Which thieves can be picked comes from the simulation's registry (`allThieves`), and how many from the museum's van tiles, the limit `newState` already enforces. So the Hacker, Acrobat and Grifter unlock with their mechanics and no picker edit.
- Proved: `tests/picker.spec.ts` follows the title link, checks a locked thief ignores clicks, picks the Safecracker and Forger and lands on `crew=SF`, then checks the van caps the crew at three and a crew of one starts with one crew button. Unit tests, build, fuzz and all browser tests pass.
- Surprised: rebuilding every card on hover removed the card under the pointer before the click landed, so hover now updates only the highlight and the strip.
- Not finished: the backdrop is the plain navy sheet, not the dimmed museum the mockup showed; a 3D museum behind the picker belongs with the case-the-joint screen (#11), which adds the floor plan and van choice.
