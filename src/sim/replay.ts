// Replays (SPEC.md section 10): seed, crew and action list as one string that
// is safe in a URL without escaping. It uses only letters, digits and - . _ ~:
//
//   qp1~museum-1~MSF~Smove.pEENN_Spick.a8-5_end
//
// Parts, split on ~: the format version, the seed (a hand-made museum's id or
// a generated museum's seed), the crew as thief letters followed by v<n> when
// the van parks at position n other than the first (MSFv1), and the actions split
// on _. An action is fields split on . : first the thief letter and the action
// kind run together ("end" has no thief), then any of a<x>-<y> (at),
// p<dirs> (path), i<id> (id) and f<n> (fumbles before winning the
// action's mini-game, 3.11). Replays without f decode as before.

import { thiefByLetter, thiefDef } from './registry.ts';
import type { Action, Dir, ThiefKind } from './types.ts';

export const REPLAY_VERSION = 'qp1';

export interface Replay {
  seed: string;
  crew: ThiefKind[];
  /** Where the van parks: an index into the museum's van positions. Absent means the first. */
  van?: number;
  actions: Action[];
}

const SAFE = /^[A-Za-z0-9-]+$/;

export function encodeReplay(replay: Replay): string {
  if (!SAFE.test(replay.seed)) throw new Error(`seed ${replay.seed} must use only letters, digits and -`);
  const crew = replay.crew.map((k) => thiefDef(k).letter).join('') + (replay.van ? `v${replay.van}` : '');
  return [REPLAY_VERSION, replay.seed, crew, replay.actions.map(encodeAction).join('_')].join('~');
}

export function decodeReplay(text: string): Replay {
  const parts = text.trim().split('~');
  if (parts.length !== 4) throw new Error('a replay has four parts split by ~');
  const [version, seed = '', crew = '', actions = ''] = parts;
  if (version !== REPLAY_VERSION) throw new Error(`unknown replay version ${version}`);
  if (!SAFE.test(seed)) throw new Error(`bad seed ${seed}`);
  const m = /^([A-Z]*)(?:v(\d+))?$/.exec(crew);
  if (!m) throw new Error(`bad crew ${crew}`);
  return {
    seed,
    crew: [...(m[1] as string)].map(letterToKind),
    ...(m[2] && Number(m[2]) > 0 ? { van: Number(m[2]) } : {}),
    actions: actions === '' ? [] : actions.split('_').map(decodeAction),
  };
}

function encodeAction(a: Action): string {
  if (a.kind === 'end') return 'end';
  if (a.thief === undefined) throw new Error(`action ${a.kind} has no thief`);
  if (!/^[a-z][a-z-]*$/.test(a.kind)) throw new Error(`action kind ${a.kind} must be lowercase letters and -`);
  const fields = [thiefDef(a.thief).letter + a.kind];
  if (a.at) fields.push(`a${a.at.x}-${a.at.y}`);
  if (a.path) fields.push(`p${a.path.join('')}`);
  if (a.id !== undefined) {
    if (!SAFE.test(a.id)) throw new Error(`action id ${a.id} must use only letters, digits and -`);
    fields.push(`i${a.id}`);
  }
  if (a.fumbles !== undefined) fields.push(`f${a.fumbles}`);
  return fields.join('.');
}

function decodeAction(text: string): Action {
  if (text === 'end') return { kind: 'end' };
  const [head = '', ...fields] = text.split('.');
  const m = /^([A-Z])([a-z][a-z-]*)$/.exec(head);
  if (!m) throw new Error(`bad action ${text}`);
  const action: Action = { kind: m[2] as string, thief: letterToKind(m[1] as string) };
  for (const f of fields) {
    const value = f.slice(1);
    if (f[0] === 'a') {
      const at = /^(\d+)-(\d+)$/.exec(value);
      if (!at) throw new Error(`bad tile in ${text}`);
      action.at = { x: Number(at[1]), y: Number(at[2]) };
    } else if (f[0] === 'p') {
      if (!/^[NESW]+$/.test(value)) throw new Error(`bad path in ${text}`);
      action.path = [...value] as Dir[];
    } else if (f[0] === 'i') {
      action.id = value;
    } else if (f[0] === 'f') {
      if (!/^\d+$/.test(value)) throw new Error(`bad fumbles in ${text}`);
      action.fumbles = Number(value);
    } else throw new Error(`bad field ${f} in ${text}`);
  }
  return action;
}

function letterToKind(letter: string): ThiefKind {
  const def = thiefByLetter(letter);
  if (!def) throw new Error(`no thief with letter ${letter}`);
  return def.kind;
}
