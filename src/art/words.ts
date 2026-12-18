// Titles, invented artists and catalogue notes. Every name is made up: given
// names are ordinary, surnames are built from parts and checked against a
// list of real artists' surnames so a combination never lands on one.

import type { Palette } from './palettes.ts';
import { int, pick, type Rng } from './rng.ts';
import type { StyleId } from './styles.ts';

const GIVEN = [
  'Agathe', 'Bertram', 'Cyril', 'Dagny', 'Edda', 'Felix', 'Greta', 'Hollis', 'Ilse', 'Ines',
  'Jonah', 'Kasimir', 'Lotte', 'Mabel', 'Marek', 'Nils', 'Odile', 'Ottilie', 'Pim', 'Quentin',
  'Rosalind', 'Sabine', 'Teodor', 'Ursula', 'Vera', 'Wendell', 'Yusuf', 'Zelda', 'Henrike', 'Aurelio',
];
const SURNAME_START = [
  'Ash', 'Brem', 'Cal', 'Dorn', 'Fen', 'Gall', 'Hollo', 'Ister', 'Kell', 'Lom', 'Marr',
  'Nest', 'Orr', 'Pell', 'Quill', 'Rook', 'Sall', 'Thorn', 'Ulm', 'Vane', 'Wick', 'Yarr',
];
const SURNAME_END = ['by', 'wick', 'ard', 'ton', 'mere', 'sley', 'ow', 'ett', 'ham', 'ing', 'ford', 'ish'];

/** Surnames of real artists a generated name must never use. */
export const REAL_SURNAMES = new Set([
  'albers', 'bacon', 'calder', 'frankenthaler', 'giacometti', 'hepworth', 'hockney', 'kandinsky',
  'kelly', 'klee', 'louis', 'martin', 'matisse', 'miro', 'mondrian', 'moore', 'newman', 'noland',
  'picasso', 'pollock', 'riley', 'rothko', 'stella', 'vasarely', 'turner', 'constable', 'hirst',
]);

const PLACES = ['Vellmouth', 'Ormsby Quay', 'Saltmere', 'Highcombe', 'Little Dorran', 'Westgarth', 'Pell Island', 'Brackenford'];
const ROOMS = ['Waiting Room', 'Stairwell', 'Lido', 'Bank Lobby', 'Laundry', 'Signal Box'];

// Every title has at least one slot, so a wall of 40 pieces does not repeat
// itself (rule added after the issue #12 contact sheet showed four pieces
// called "The Night Porter"). Figure titles fit any of the three poses.
const TITLES: Record<StyleId, readonly string[]> = {
  'hard-edge': ['{C} over {D}', '{C} Event', 'Interval in {C}', 'Horizon, {P}', 'Two Weights in {C}', 'Corner Piece ({C})', 'Afternoon Rule No. {n}', 'Untitled ({c} and {d})'],
  'colour-field': ['{C} Weather', 'Late {C}', '{P} at Dusk', 'The {C} Room', 'Low Tide, {P}', 'Field with {C}', 'Untitled ({c} on {d})'],
  'line-study': ['Contour Study No. {n}', 'Survey of a Small Hill near {P}', '{P}, Surveyed', 'Rings for an Absent Tree, No. {n}', 'Study for a Pond in {P}', 'Drawing with {C} Error'],
  figure: ['The Night Porter of {P}', 'Figure Waiting for the {P} Bus', 'Attendant No. {n}', 'Visitor in {C}', 'Monument to Nobody from {P}', 'Small {C} Sentry', 'Collector, {P}'],
  tiles: ['Pattern for a {R}', 'Floor of the {P} Baths', '{n} Turns', 'Tiles for a Kitchen in {P}', '{C} Repeat'],
};

const NOTES_GENERAL = [
  'Insured for more than the building it hangs in.',
  "Previously attributed to the artist's neighbour, who did not object.",
  'Restored in 1987, regrettably.',
  'Lent by a private collector who has asked to remain somewhere warm.',
  'Hung upside down for eleven years without complaint.',
  'Bought at auction by a man who believed he was bidding on a chair.',
  "The gallery's most photographed work, chiefly by people photographing the bench.",
  "Withdrawn from a retrospective at the artist's request, then at the curator's.",
  'Gifted to the nation, which has never said thank you.',
  'Cleaned once. The cleaner left the profession.',
  'Valued twice in one week, with results that did not agree.',
  'Sold four times without leaving the storeroom.',
  'Catalogued as unfinished by everyone except the artist.',
];

const NOTES: Record<StyleId, readonly string[]> = {
  'hard-edge': [
    'Painted with a ruler the artist claimed to have won at cards.',
    'The {c} was mixed once and never matched again.',
    'The artist measured everything twice and the frame not at all.',
    'Every edge masked by hand. The tape is in a separate collection.',
  ],
  'colour-field': [
    'Painted flat on the studio floor, where the dog also worked.',
    'Meant to be stood before for nine minutes. Most visitors manage two.',
    'Best seen from across the room, which is where the guard stands.',
    'Three coats of {c}, according to the receipts.',
  ],
  'line-study': [
    'Drawn in one sitting, then corrected in eleven more.',
    'A survey of a hill the artist never found again.',
    'The {c} line was added in 1983 by somebody else.',
    'Originally a sketch for a door handle.',
  ],
  figure: [
    'Cast in an edition of three. Two are accounted for.',
    'The model was paid in lunches.',
    'Moved by four porters in 1962 and by none since.',
    'Weighs about as much as a small car. Plan accordingly.',
    'The plinth is original. The figure was a later addition.',
  ],
  tiles: [
    'Designed for a swimming baths that was never built.',
    'Commissioned as a floor and hung on a wall after the first complaint.',
    'The pattern repeats, the artist insisted, only by coincidence.',
  ],
};

export interface Label {
  readonly title: string;
  readonly artist: string;
  readonly note: string;
}

function surname(r: Rng): string {
  for (;;) {
    const name = pick(r, SURNAME_START) + pick(r, SURNAME_END);
    if (!REAL_SURNAMES.has(name.toLowerCase())) return name;
  }
}

function fillSlots(r: Rng, template: string, palette: Palette): string {
  const [c, d] = [palette.colours[0].name, palette.colours[1].name];
  const cap = (s: string) => s.replace(/(^|\s)\S/g, (x) => x.toUpperCase());
  return template
    .replaceAll('{C}', cap(c))
    .replaceAll('{D}', cap(d))
    .replaceAll('{c}', c)
    .replaceAll('{d}', d)
    .replaceAll('{P}', pick(r, PLACES))
    .replaceAll('{R}', pick(r, ROOMS))
    .replaceAll('{n}', String(int(r, 2, 31)));
}

export function makeLabel(r: Rng, style: StyleId, palette: Palette): Label {
  const title = fillSlots(r, pick(r, TITLES[style]), palette);
  const given = pick(r, GIVEN);
  const family = surname(r);
  const artist = r() < 0.2 ? `${given[0]}. ${family}` : `${given} ${family}`;
  const notes = r() < 0.5 ? NOTES[style] : NOTES_GENERAL;
  const note = fillSlots(r, pick(r, notes), palette);
  return { title, artist, note };
}
