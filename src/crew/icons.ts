// Line icons for the info card's action tiles, 24 by 24, stroked in the
// current text colour. Drawn by hand for this game; no icon kit.

const ICONS = {
  move: '<ellipse cx="8.5" cy="8" rx="2.6" ry="4"/><ellipse cx="15.5" cy="15" rx="2.6" ry="4"/><path d="M7.5 13.5h2M14.5 20.5h2"/>',
  peek: '<path d="M4 3v18"/><path d="M7 12s3-5 7.5-5S22 12 22 12s-3 5-7.5 5S7 12 7 12z"/><circle cx="14.5" cy="12" r="2"/>',
  knock: '<rect x="4" y="9" width="9" height="10" rx="2"/><path d="M7 9V7M10 9V7M16.5 9.5c1.6 1.6 1.6 5.4 0 7M19.5 7c3 3 3 9.5 0 12.5"/>',
  smash: '<rect x="4" y="6" width="16" height="13"/><path d="M12 6l-2 4.5 3 2-2.5 6.5M14 10l3-1"/>',
  subdue: '<path d="M4 17h12M6 17v-3a3 3 0 0 1 3-3h2"/><circle cx="13" cy="11" r="2"/><path d="M15 3h4l-4 4h4"/>',
  force: '<rect x="4" y="3" width="10" height="18"/><circle cx="11" cy="12" r="0.6"/><path d="M12 15l8-8 1.5 2"/>',
  drag: '<circle cx="4.5" cy="16" r="2"/><path d="M7 16h7M3 20h12M14 9H8M17 9h4M18.5 6.5L21 9l-2.5 2.5"/>',
  pick: '<rect x="4" y="11" width="13" height="10" rx="1"/><path d="M7 11V8a3.5 3.5 0 0 1 7 0v3M10.5 15v2M17 16h4l1-1"/>',
  open: '<path d="M4 13h16v7H4z"/><path d="M4 13l3-7h10l3 7"/><path d="M12 16v1.5"/>',
  swap: '<rect x="3" y="3" width="8" height="10"/><rect x="13" y="11" width="8" height="10"/><path d="M14 3h4v4M16.5 5.5L18 7l1.5-1.5M10 21H6v-4M7.5 18.5L6 17l-1.5 1.5"/>',
  loop: '<rect x="3" y="6" width="12" height="9" rx="1"/><path d="M15 9l5-3v9l-5-3"/><path d="M6 19a4 3 0 0 0 7 0M12 17.5l1 1.5 1.5-.8"/>',
  terminal: '<rect x="3" y="4" width="18" height="12" rx="1"/><path d="M8 20h8M12 16v4M7 8l2.5 2L7 12M11 12h5"/>',
  radar: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 12l6-5"/><circle cx="16" cy="15" r="1"/>',
  lasers: '<circle cx="12" cy="4.5" r="2"/><path d="M12 7v7l-3 6M12 14l3 6M8.5 10.5l3.5-1.5 3.5 1.5"/><path class="laser" d="M2 12h5M17 12h5"/>',
  vent: '<rect x="3" y="6" width="18" height="12" rx="1"/><path d="M6 9.5h12M6 12h12M6 14.5h12"/>',
  climb: '<path d="M8 3v18M16 3v18M8 7h8M8 11h8M8 15h8M8 19h8"/>',
  window: '<rect x="4" y="3" width="16" height="18"/><path d="M12 3v6M4 12h5M12 12l-3-3M12 12l4 1M12 12l-1 5M12 12l5-4"/>',
  unbolt: '<rect x="3" y="4" width="9" height="16"/><path d="M12 12h4M14 9.5h6v5h-6zM20 12h1.5"/>',
  disguise: '<path d="M8 3l4 5 4-5"/><rect x="7" y="8" width="10" height="13" rx="1"/><circle cx="12" cy="13" r="2"/><path d="M9.5 18h5"/>',
  take: '<rect x="5" y="9" width="14" height="12"/><path d="M12 3v9M8.5 6.5L12 3l3.5 3.5"/>',
  close: '<rect x="4" y="3" width="10" height="18"/><circle cx="11.5" cy="12" r="0.6"/><path d="M21 12h-5M18 9.5L15.5 12 18 14.5"/>',
  hand: '<rect x="3" y="8" width="7" height="8"/><path d="M12 12h9M18 9l3 3-3 3"/>',
  /** Any action with no icon of its own yet. */
  action: '<circle cx="12" cy="12" r="8"/><path d="M12 8v5M12 16v.5"/>',
  chat: '<path d="M4 5h16v10h-9l-4 4v-4H4z"/><path d="M8 9h8M8 12h5"/>',
} as const;

export type IconName = keyof typeof ICONS;

export function icon(name: IconName): string {
  return `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
}

/** The loud mark: a sound wave. */
export const WAVE = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3c1.4 1.4 1.4 2.6 0 4M5 1.5c2.4 2.4 2.4 4.6 0 7"/></svg>';

/** The "watch out" mark: a warning triangle. */
export const WARN = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1l5 9.5H1z"/><path d="M6 5v2.5"/></svg>';
