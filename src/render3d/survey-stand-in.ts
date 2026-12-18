// A stand-in for fog of war, for showing rooms rise. Until issue #6 narrows
// playerView, every room is surveyed from the first turn, so no room ever
// rises. With ?view=3d&survey=walk the 3D view is handed views in which a room
// counts as surveyed only once a thief has stood in it or next to it. It
// changes only what this view draws, never the state. Delete it when #6 lands.

import type { BoardView, CreateBoardView } from '../board-view.ts';
import type { PlayerView } from '../sim/index.ts';

export function withWalkedSurvey(create: CreateBoardView): CreateBoardView {
  return (container) => {
    const inner = create(container);
    const seen = new Set<number>();
    let museum = '';
    const narrow = (view: PlayerView): PlayerView => {
      if (view.map.id !== museum) {
        museum = view.map.id;
        seen.clear();
      }
      const { map } = view;
      for (const t of view.crew) {
        for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const x = t.pos.x + dx, y = t.pos.y + dy;
          if (x < 0 || y < 0 || x >= map.width || y >= map.height) continue;
          const room = map.roomOf[y * map.width + x] ?? -1;
          if (room >= 0) seen.add(room);
        }
      }
      return { ...view, surveyed: view.surveyed.filter((r) => seen.has(r)) };
    };
    const view: BoardView = {
      show: (v) => inner.show(narrow(v)),
      play: (events, v) => inner.play(events, narrow(v)),
      skip: () => inner.skip(),
      setOverlay: (o) => inner.setOverlay(o),
      focus: (t) => inner.focus(t),
      onInput: (h) => inner.onInput(h),
      destroy: () => inner.destroy(),
    };
    return view;
  };
}
