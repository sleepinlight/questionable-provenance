# 99: Fun report tries other seatings

- Built: when a crew's listed seating finds no win, `measureMuseum` in `src/bots/fun.ts` tries the crew's other seatings, in the same way for the run with guards removed, and counts the crew as winning if any seating wins. The route searches that follow use the seating that won. When the first seating wins, which is the common case, it costs no extra searches. Chaya chose this over widening the beam.
- Why: crew order decides who starts on which van tile. With #89's minimum crew of three, museum 1's only trio is seated F M S, which the search bot at beam 16 cannot win, so the fun check called museum 1 unwinnable.
- Proved: a unit test plays F M S, confirms that seating alone finds no win, and checks the report still finds a win with another seating and that its replay plays to a win. `qp fun` on this branch merged with #92's branch reports museum 1 winnable.
- Not finished: once six thieves exist, a trio that no seating wins tries all six seatings. That's the cost of an unwinnable crew, and it's rare.
