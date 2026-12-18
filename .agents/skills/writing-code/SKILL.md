---
name: writing-code
description: Code placement rules for Questionable Provenance (TypeScript, src/sim rules engine, board views, heist screen, crew card, bots, tools). Says which folder owns each decision, how folders may call each other, and the placement map to write before any diff. Use whenever planning, writing, refactoring or self-reviewing code in this repository, and before showing or committing a diff. Not for SPEC.md rule design or art direction.
---

# Writing code: where logic lives

The failure this skill exists for: logic lands at the call site because that is the shortest path to working code. Each diff looks fine on its own; the drift only shows across files after it has spread. In this repo it usually looks like a second list of action, fixture or thief kinds, a copied number or colour, or a screen working out a rule the simulation already knows. Catch it before the diff, not in review.

## Before any diff: the placement map

Before writing code, list every new or moved function, list, constant and branch:

- what it decides or holds
- the file it lives in, and which folder owns that decision (see "Who owns what")
- every call into another folder, confirming it goes through that folder's public entry (for the simulation, `src/sim/index.ts`)
- any second copy of something that already has a home, and why it cannot read the home instead

Put the map at the top of the pull request description. If something has no obvious owner, or its owner is a folder your issue does not own, stop and ask in your report instead of placing it where it is convenient.

## Who owns what

- `src/sim/`: every rule. Whether an action is legal, what it costs, whether it is loud, why it is blocked, what a thief or guard can see, how a turn resolves, the museum format, the player's view (`playerView`), replays. Rules numbers live in `src/sim/tuning.ts`.
- `src/sim/mechanics/`: one file per thief or obstacle. Each registers its thief, fixtures, actions and hooks; adding one edits no core file.
- `src/board-view.ts`: the contract between the heist screen and the board views. Types only.
- `src/render2d/`, `src/render3d/`: drawing and pointer input only. They draw the `PlayerView`, events and overlay they are handed and report clicks as tiles. 3D sizes, lights and timings live in `src/render3d/theme.ts`.
- `src/ui/`: the heist screen turns input into actions and hands views what to draw.
- `src/look/`: what the interface, the crew card and both views share about how the game looks: colours (`palette.ts`, also written into CSS as `:root` variables), walking motion and crowd placement (`motion.ts`), the heist screen's panel sizes.
- `src/crew/`: how the thieves look and read (portraits, names, taglines, icons, the info card). Presentation only.
- `src/art/`: generated artwork and the collection store.
- `src/gen/`: the museum generator and viability check.
- `src/bots/`, `tools/`: players and measurements of the rules. Bot weights stay in the bot files, not in `tuning.ts`.

## Rules

1. **Logic goes to the owner of the decision, not to the first caller.** Test: which folder would have to change if this rule changed? It lives there, even if only one other folder calls it today. An action's AP cost, noise and "not possible because" reason are rules, so they belong to the action's mechanic file, not to the card or the heist screen.
2. **Views and screens are thin.** A board view never decides legality, costs or what a click means. The heist screen and the crew card never branch on a specific action, fixture or thief kind (`'door'`, `'pick'`, `'muscle'`) to decide behaviour; they render what the simulation returns.
3. **Cross-folder calls go through the public entry.** Outside `src/sim/`, import only from `src/sim/index.ts`; never from `tuning.ts`, `registry.ts`, `world.ts` or a mechanic file. Nothing in `src/sim/` imports from outside it. Board views do not import from `src/ui/` or `src/crew/`; what they share with the interface is in `src/look/`. `tools/boundaries.test.ts` fails a pull request that breaks these.
4. **Return what the caller shows, not what it must interpret.** When two callers need the same decision, such as the click layer and the info card both asking "can this thief do this here, and if not why", add one function in the owning folder that returns display-ready data, and have both callers render it.
5. **Answer the player's question, not hand out the parts.** If a screen combines several simulation calls to decide what one input means (what pointing at or clicking this tile does), the rule is living in the screen. Give the simulation one function that answers the question the player is asking, such as "what can I see" or "what can I do here", and have the screen render the answer. Handing callers a list of legal moves, or any other raw ingredient, lets the logic spill out to them.
6. **Screens only get answers built from the player's view.** A view or screen that can call a full-truth check, such as an action's `check()` against the real state, will eventually leak fog of war through a hint, a refusal or a "blocked" reason. Screens and views never call a full-truth check (`check`, `legalActions`, `canEnter`/`passable`, a dry-run `step`). Those stay exported from `src/sim/index.ts` for the rules, bots and tools. A screen asks a simulation function built from `playerView` instead. A screen may still call `step()` to play the action the player chose, and may check each action while loading a replay string. On main the heist screen also calls `check()` before `step()` on a click and a dry-run `step()` for hints; #158 replaces both, and a new screen must not copy them. Review enforces this, because the import test can't tell a screen's call from a bot's. The one deliberate exception is the crew win checks (`canWin`, `winningCrews`): they judge the full museum because Andy decided screens block crews that truly cannot win, which only the full museum can tell.
7. **One flow, one function.** Do not add a second named function for a second mode of the same flow, such as a `legalMoves` beside `moveOptions`, one fogged and one full truth. Let the rule that owns the flow take the state it should judge: the player's view for the screen, the full state for the rules and bots.
8. **One list per concept.** Never keep a second list of action kinds, fixture kinds, thief kinds, event types, numbers or colours. Read the registry or the home file. When presentation needs data per kind (an icon, a portrait, a 3D look, a fixture drawing), key it by kind, give a fallback for unknown kinds, and put it in one file per kind or one table in the presenting folder.
9. **Wording and numbers live once.** Copy that describes a rule (an action's label, a blocked reason) lives with the rule. Copy that is pure flavour (taglines, catalogue notes) lives with the presentation. A number from SPEC.md sections 3 and 4 is defined only in `tuning.ts` and reaches other folders through the simulation.
10. **Decisions are small pure functions.** Rules take plain state and return plain values, so tests call them directly. DOM, canvas, three.js, timers and local storage stay at the edges. Test a rule in `src/sim` by calling it, not by driving the browser.
11. **Needing a change outside your owned folders is a stop, not a copy.** AGENTS.md says to stop and ask; copying the logic into your own folder to avoid asking is exactly the drift this skill prevents. Once the owner agrees, make the change in your pull request.
12. **Do it right the first time, in the pull request you are in.** When the right fix is bigger than the narrow one, such as a redesign that moves a rule out of a screen, make it in the current pull request. Do not ship the narrow fix with a follow-up issue for the real one. When a reviewer finds a gap, the thread that wrote the code fixes it on its own branch, even after the pull request has merged; nobody starts a new thread or files a follow-up issue for it.

## Worked example: hidden guards in the move preview (#141, #158)

#141 asked the move preview not to reveal what the crew had not seen. The first fix fogged the preview and added a separate full-truth `legalMoves` for the rules and bots. Every review then found the leak had moved: the heist screen still worked out each tile's hover hint and click by combining five simulation answers itself, one of them a full-truth `check()`, so pointing at tiles still found the hidden guard and a refused click named the hidden tile. The decision was to redesign in the same pull request (#158), not file a follow-up issue: the simulation is to answer "what can this thief do here", per tile, from the crew's knowledge, and the screen is to only render that answer. Rules 5, 6, 7 and 12 come from this.

## Worked example: Muscle drag (#37)

Before: actions were listed in three places. The simulation's registry knew every action. `src/ui/heist.ts` kept its own `ORDER` and `VERB` lists of clickable kinds and labels. `src/crew/roster.ts` kept a third list of each thief's card actions with labels, notes and costs read straight from `tuning.ts`. When #37 made the simulation offer `drag`, the card showed it but the heist screen's list did not, so the player could not click an action the rules allowed. Nobody had to make a mistake for this to happen; it followed from having three lists.

After: the action's label, loudness and blocked reason live on its `ActionDef` in the mechanic file. One simulation function returns, for a thief in a state, every action with its label, cost, loudness, whether it is possible and why not. The click layer and the card both render that list. A new action in a mechanic file appears on the card and becomes clickable with no other edit; only its icon is added in `src/crew/`, keyed by action kind.

## Gotchas in this repo

- `src/sim/mechanics/index.ts` and `src/sim/museums/index.ts` load files with `import.meta.glob`, so anything importing `src/sim` must run under Vite or Vitest. New command line tools go through `tools/qp.mjs`.
- Mechanic hooks run in mechanic id order. Choosing or renaming an id changes the order of security phases and noise handling.
- State is copied by JSON on every step. Keep it plain data: no `Map`, `Set`, class instances or meaningful `undefined`.

## Self-check before showing a diff

- Does any view, screen or card branch on a specific action, fixture or thief kind, or work out a rule itself?
- Does any file outside `src/sim/` import from `src/sim/` other than `index.ts`?
- Did this add a second list, number, colour or piece of rule wording that already has a home?
- Is the same flow written in two places?
- Can each new rule be tested by calling a function, without a browser?
- Does a screen combine several simulation calls to decide what one input means, or call anything that judges the real state instead of the player's view?
- Is this the right fix, or a narrow one with the real fix left for a follow-up issue?

Fix anything that fails before showing the diff, and say in the placement map what moved.
