# 29: Flat view fixes from the #23 review

- Built: hedges are a solid clump of foliage with an outline and a "hedge · cover" note; room names sit in the first row run wide enough to clear fixtures, the target and its label; doors in vertical walls draw a vertical leaf; the won and lost banner sits at the top of the side panel instead of over the board.
- `fit()` and `focus()` now use the part of the board the panels leave clear, so the taller info card never covers the map on load or after selecting a thief.
- `src/art/wall.css` uses the shared `:root` colours.
- Proved: before and after screenshots of museum 1 at turn 1 and on the won screen; the museum 1 Playwright win passes.
- Not finished: the night clock waits for #6.
