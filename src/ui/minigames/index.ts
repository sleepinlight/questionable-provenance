// The mini-game overlay (SPEC.md 3.11, issue #71). The heist screen opens it
// when the action the player chose has a challenge; it covers the board, so
// the board is frozen, plays the game keyed by the challenge's game name, and
// resolves with the number of fumbles before the win. A fumble is a go whose
// time ran out: it costs nothing in the heist, and the player tries the same
// puzzle again, a little easier, until they win. There is no way out but
// winning. On a wired fixture the overlay counts the fumbles forgiven and
// says when the wiring trips; the rules start the alarm once the action is
// sent with its count. A challenge played once (the getaway chase) has no
// retry: its first fumble is final.
//
// Input goes to the game in the drawing's units: Space or Enter, a pointer
// press, the drag that follows it, and any other key (game.ts).

import { wireTrips, type Challenge } from '../../sim/index.ts';
import { GAMES } from './games.ts';
import type { GameRun } from './game.ts';
import './minigames.css';

export { flagOn, minigameFlags, minigameSetting, saveMinigameSetting, SETTINGS, type MinigameFlags, type MinigameSetting } from './setting.ts';

export interface MinigameOptions {
  challenge: Challenge;
  /** What is being attempted, such as "Augustin Pell: pick lock, 2 AP, silent". */
  title: string;
  /** The Relaxed setting: no timer, wider windows. */
  relaxed: boolean;
  /** The museum's target, as the seed its artwork is drawn from (state.map.id). */
  target: string;
}

declare global {
  interface Window {
    /** Test hook while a mini-game is open: its game, phase and fumbles, and the solver playing it to a win through real input. */
    minigame?: { game: string; phase: () => Phase; fumbles: () => number; solve(): Promise<void> };
  }
}

type Phase = 'ready' | 'run' | 'fumble' | 'over' | 'won';

/** Milliseconds the win shows before the overlay closes. */
const WON_MS = 700;

/** Whether this challenge opens a game; a name with no game counts as clean. */
export function hasGame(challenge: Challenge): boolean {
  return challenge.game in GAMES;
}

/**
 * Play the challenge's game over root; resolves with the fumbles before the
 * win. A challenge played once (challenge.once) resolves with 1 after its
 * first fumble, with no retry.
 */
export function playMinigame(root: HTMLElement, o: MinigameOptions): Promise<number> {
  const game = GAMES[o.challenge.game];
  if (!game) return Promise.resolve(0);
  const c = o.challenge;
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  const box = el('div', 'minigame');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', game.name);
  const panel = box.appendChild(el('div', 'minigame-panel'));
  const head = panel.appendChild(el('header', 'minigame-head'));
  head.append(el('b', '', game.name), el('span', '', o.title));
  const timer = panel.appendChild(el('div', 'minigame-timer'));
  const left = timer.appendChild(el('i', ''));
  const svg = panel.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
  svg.setAttribute('viewBox', '0 0 420 220');
  svg.classList.add('minigame-stage');
  const wire = panel.appendChild(el('p', 'minigame-wire'));
  const say = panel.appendChild(el('p', 'minigame-say'));
  const go = panel.appendChild(el('button', 'minigame-go'));
  go.type = 'button';
  root.append(box);

  let phase: Phase = 'ready';
  let fumbles = 0;
  let run: GameRun = game.start(svg, { seed: c.seed, level: c.level, fumbles, relaxed: o.relaxed, still, target: o.target });
  let t0 = 0;
  let frame = 0;
  /** The pointer is held after a press on the drawing: moves and the release go to the game's drag. */
  let held = false;
  const tripped = () => wireTrips(c, fumbles);
  const now = () => (phase === 'run' ? performance.now() - t0 : 0);

  return new Promise<number>((resolve) => {
    const render = () => {
      box.dataset.phase = phase;
      box.dataset.tripped = String(tripped());
      const t = now();
      run.draw(t, phase === 'run');
      const share = run.budget === null ? 1 : phase === 'run' ? Math.max(0, 1 - t / run.budget) : phase === 'ready' ? 1 : 0;
      left.style.width = `${share * 100}%`;
      timer.hidden = run.budget === null;
      wire.textContent = c.once
        ? 'One go: no second try.'
        : !c.wired
          ? 'Not wired. A fumble costs only time.'
          : tripped()
            ? 'Alarm tripped. Finish anyway: the guards hunt once you are done.'
            : `Wired. Fumbles ${fumbles} of ${c.forgiven} forgiven.`;
      say.textContent =
        phase === 'ready'
          ? `${c.note} ${game.how}`
          : phase === 'fumble' || phase === 'over'
            ? fumbleText()
            : phase === 'won'
              ? `Done${fumbles ? `, after ${fumbles} fumble${fumbles > 1 ? 's' : ''}` : ''}.`
              : run.note;
      // Hidden but still taking its room, so the centred panel never moves between phases.
      go.style.visibility = phase === 'run' || phase === 'won' ? 'hidden' : '';
      go.replaceChildren(document.createTextNode(phase === 'over' ? 'Continue ' : phase === 'fumble' ? 'Try again ' : 'Start '), el('kbd', '', 'Space'));
    };
    const fumbleText = () => {
      const easier = 'Same puzzle, a little easier.';
      if (c.once) return `Time ran out. ${run.note}`.trim();
      if (!c.wired) return `Time ran out: fumble ${fumbles}. No AP lost, no noise. ${easier}`;
      if (tripped() && !wireTrips(c, fumbles - 1)) return `Fumble ${fumbles} on a wired fixture: the alarm is tripped. ${easier}`;
      if (tripped()) return `Fumble ${fumbles}. The alarm is already tripped. ${easier}`;
      return `Time ran out: fumble ${fumbles} of ${c.forgiven} forgiven. No AP lost, no noise. ${easier}`;
    };
    const tick = () => {
      if (phase !== 'run') return;
      if (run.budget !== null && now() >= run.budget) {
        fumbles += 1;
        held = false;
        phase = c.once ? 'over' : 'fumble';
        render();
        return;
      }
      render();
      frame = requestAnimationFrame(tick);
    };
    /** Start, try again, or after a final fumble continue. */
    const next = () => {
      if (phase === 'over') return close();
      if (phase !== 'ready' && phase !== 'fumble') return;
      if (phase === 'fumble') run = game.start(svg, { seed: c.seed, level: c.level, fumbles, relaxed: o.relaxed, still, target: o.target });
      phase = 'run';
      t0 = performance.now();
      frame = requestAnimationFrame(tick);
      render();
    };
    /** Hand one input to the game; a win ends the go. */
    const input = (won: boolean) => {
      if (won) {
        phase = 'won';
        held = false;
        cancelAnimationFrame(frame);
        render();
        setTimeout(close, WON_MS);
      } else render();
    };
    /** The pointer in the drawing's units (its viewBox). */
    const at = (e: PointerEvent) => {
      const m = svg.getScreenCTM()?.inverse();
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
      return { x: p.x, y: p.y };
    };
    // The board is frozen: every key stops here while the overlay is open.
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      const press = e.key === ' ' || e.key === 'Enter';
      if (press || (phase === 'run' && run.key)) e.preventDefault();
      if (e.repeat && press) return;
      if (phase !== 'run') {
        if (press) next();
      } else if (press) input(run.press(now()));
      else if (run.key) input(run.key(now(), e.key));
    };
    const close = () => {
      document.removeEventListener('keydown', onKey, true);
      delete window.minigame;
      box.remove();
      resolve(fumbles);
    };
    document.addEventListener('keydown', onKey, true);
    go.addEventListener('click', next);
    svg.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (phase !== 'run') return;
      held = true;
      svg.setPointerCapture?.(e.pointerId);
      input(run.press(now(), at(e)));
    });
    svg.addEventListener('pointermove', (e) => {
      if (phase === 'run' && held && run.drag) input(run.drag(now(), at(e), 'move'));
    });
    const up = (e: PointerEvent) => {
      if (!held) return;
      held = false;
      if (phase === 'run' && run.drag) input(run.drag(now(), at(e), 'up'));
    };
    svg.addEventListener('pointerup', up);
    svg.addEventListener('pointercancel', up);
    window.minigame = {
      game: c.game,
      phase: () => phase,
      fumbles: () => fumbles,
      async solve() {
        const pause = (ms: number) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
        // A timer can fire late while the 3D board draws, so sleep to just before the moment and spin to it.
        const until = async (ms: number) => {
          const at = performance.now() + ms;
          await pause(ms - 60);
          while (performance.now() < at);
        };
        const key = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
        const point = (type: string, p: { x: number; y: number }) => {
          const s = new DOMPoint(p.x, p.y).matrixTransform(svg.getScreenCTM()!);
          svg.dispatchEvent(new PointerEvent(type, { clientX: s.x, clientY: s.y, bubbles: true, pointerId: 1, isPrimary: true }));
        };
        while (phase !== 'won' && phase !== 'over') {
          if (phase !== 'run') key();
          else {
            const step = run.solve(now());
            if (typeof step === 'number') {
              await until(step);
              key();
            } else {
              const path = Array.isArray(step) ? step : [step];
              point('pointerdown', path[0]!);
              for (const p of path.slice(1)) {
                await pause(16);
                point('pointermove', p);
              }
              point('pointerup', path[path.length - 1]!);
            }
          }
          await pause(0);
        }
      },
    };
    render();
    go.focus();
  });
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
