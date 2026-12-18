# 130 follow-up: a background behind the 3D hover note

- Built: the 3D board's hover note (action labels and the cover note) now sits on a dark card with an amber border, like the flat view's margin notes, instead of floating as orange text. One CSS rule in `src/render3d/board3d.css`, using the page and note colours the view already sets from `theme.ts`.
- Why: the playtester found the cover note from #152 ran over walls and the street label. Andy picked option A: merge #152 as it is, and fix the note background in a follow-up from this thread.
- Proved it: a screenshot hovering a covered tile on a scratch museum (not committed); tests, build and browser tests.
- Not done: the flat view's thin eye stays as it is, per Andy's call.
