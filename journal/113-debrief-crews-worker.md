# #113 Debrief counts the other crews off the main thread

- With all six thieves in, `winningCrews` on museum 1 runs 20 `canWin` searches, about 1.3 s on an orb. The debrief ran it on the main thread, so the page froze as the win screen opened.
- `src/ui/crews.worker.ts` now runs it in a module worker: the debrief shows at once with "Counting the other crews…" and fills the line in when the worker answers. The rule stays in `src/sim/`; the worker only calls `winningCrews` and `crewCount` through `src/sim/index.ts`, with the museum from `museumFor`.
- Proof: a scratch Playwright check that wins museum 1 by hand and watches long tasks: on main the longest main-thread block was 883 ms and the debrief appeared 1.6 s after the click; on this branch no long task, the debrief at 0.9 s and the count at 1.7 s ("19 other crews can pull this off."). The existing debrief test fails if the worker never answers, since the placeholder matches none of the line's wordings.
- Chose a worker over caching: the result depends only on the museum, so a cache would still freeze the first debrief for every museum.
- Not done: the case screen still runs `canWin` on the main thread, once per picked crew (cached per crew) and up to 20 times to suggest a crew when one is blocked. Left out of #113's scope.
