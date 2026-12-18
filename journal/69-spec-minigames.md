# 69: SPEC section 3.11, mini-games on quiet skills

- Built: SPEC 3.11 "Mini-games" from the Heist mini-games design. Five quiet skills get a skill-only mini-game. A fumble costs no AP, turn or noise, and you retry until you win. On a wired fixture (terminals always, the target's case and frame on normal and hard, locks never), the third fumble in a row trips the alarm.
- Also changed: the trigger list in 3.6; a note in 3.6 and 3.7 that the police arriving loses the heist until the getaway chase (#76) replaces it; the chase added last on the stretch list in section 2; a line under section 5 saying no fallback needs a mini-game; "steady hands" on the share line in section 7.
- Proved: this is a SPEC-only change, so `npm test` and a 500-heist fuzz run unchanged on the branch.
- Surprised: SPEC on main already has the Forger's swap opening the display case, so the swap's wiring follows the target's case and frame, as 3.11 says.
- Not finished: the rules (#70), the screens (#71 to #74), presets (#75) and the chase (#76).
