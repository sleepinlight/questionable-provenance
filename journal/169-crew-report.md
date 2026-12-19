# #169 Crew advice from the sim: crewReport

- The case screen decided from the raw winning crews whether the pick wins and which crew to suggest, and the debrief counted the other crews: rules living in `src/ui` (writing-code rule 5). Chaya agreed to move them.
- `crewReport(museum, crew)` in `src/sim/crews.ts` answers the player's question: can this crew win, which winning crew keeps most of it if not, how many other crews win, how many crews there are. It remembers winning crews per museum object, not per id, since every test museum is called "test".
- The crews worker now stays open while the case screen does: it starts the search when the screen opens and answers one report per full crew asked. Both screens only render the report.
- Proof: rules tests for a winning crew in two seatings, a blocked crew whose suggestion keeps two of three (fails if the suggestion keeps the fewest), and two same-id museums kept apart. A stub-worker Playwright test covers the blocked crew and its "Try" button, which no browser test covered before. 226 unit tests, 30 browser tests and a 500-heist fuzz pass.
- Surprise: every one of the 20 trios wins museum 1, the only museum, so the blocked state still shows only with a stub worker.
