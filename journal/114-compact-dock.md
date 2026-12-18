# 114: Smaller, collapsible crew bar and info card

- Built Andy's option C: the info card and crew bar drop from 226px to 128px, and C (or the tab beside the card) hides the card down to a one-row 44px crew strip. The choice is kept in local storage as `qp.card`.
- The card still shows everything SPEC 8 asks: portrait, name, role, tagline, AP, move, and every action tile with cost, loud mark and dashed outline. The detail strip is one line; a long note ends in an ellipsis and shows in full on hover.
- The "watch out" line moved from its own row to a small warning mark beside the name, read by pointing at it.
- `PANELS.bottom` in `src/look` drops from 254 to 156, so the 3D camera frames the board in the larger space. It stays framed for the open card when the card is hidden: reframing would need a change to the shared board-view contract, which Andy has not asked for yet.
- Proved with screenshots of the 3D heist screen at 1280x720 and 1440x900, card open and hidden, a blocked loud action, and the Hacker's card (the most tiles). Unit tests, build and the crew, heist and 3D Playwright specs pass.
- Surprise: the side panel already stops above the dock through `--dock`, so it and the click note grow with no extra change.
