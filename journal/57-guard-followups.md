# 57: Guard follow-ups from #6

- Built: a body in the van is no longer evidence at all, so the player's view stops marking it red when a thief stands beside the van. A hunting guard with nowhere to walk still arrests a thief it sees next to it.
- Proved: one new test and one extended test, both failing with `guard.ts` reverted; 105 unit tests pass and a 500-heist fuzz is clean.
- Surprised: the hidden body never started the alarm before, because the van blocks sight; only the drawing was wrong.
- Not finished: Chaya has not yet answered the ten rule questions from #6, so no defaults changed here.
