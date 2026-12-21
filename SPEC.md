# Questionable Provenance — game spec

A turn-based heist game for the browser. You case a procedurally generated museum, pick three thieves from a crew of six, and steal the target piece without tripping the alarm, or get back to the van before the police arrive if you do.

Copy this file to the new repo as `SPEC.md`. It is the source of truth for agents. The gameplay rules here are confirmed by Andy as of 17 December.

## 1. Pillars

1. **Readable, fair, no dice.** Anything you can see behaves predictably, and its next move is shown. Surprises come only from what you have not scouted.
2. **Crew choice is the strategy.** Every museum can be beaten by several different trios, each by a different route.
3. **Evidence, not just line of sight.** Guards react to things out of place: an empty frame, a body, a forced door.
4. **A blueprint that stands up.** The museum is a planner's drawing that rises into a paper model as you explore it, all drawn in code.

## 2. Scope layers

Each layer is a complete, submittable game. Do not start a layer until the one before is deployed. The layers set the order of work, not a schedule: the aim is to get through all four in about a day, and there are no clock deadlines.

| Layer | Contents |
|---|---|
| 1 | One hand-made museum. Muscle and Safecracker. Guards, locked doors, display case, noise, win and lose. Playable in the flat 2D view. Deployed. |
| 2 | Alarm and hunt, evidence, Forger, Hacker (cameras, terminals, electronic doors), Acrobat (lasers, vents), Grifter. Crew-pick screen. Three hand-made museums. |
| 3 | Procedural museums with the team viability check. Daily seed. Debrief screen with share text. Generated artwork and the collection wall. |
| 4 | Polish only: animation, sound, onboarding, copy. No new mechanics. |

The 3D view is built in parallel against the same simulation, as soon as the foundation is in place. The flat 2D view is what is deployed until the 3D view plays a full heist as clearly as the flat one does; the switch happens whenever that is true, not at a set time.

Stretch, only if layer 4 is in good shape, in this order: tonight's complication (6.4), starting with the private showing; then gadgets, fuse box, pressure plates, optional side loot; and last, the getaway chase (3.6), after which the chase is how the police ending always works.

## 3. Rules

### 3.1 Board
- Square grid. A generated museum is roughly 40 by 28 tiles with 12 to 16 rooms, two to three screens across. Tutorial museums are much smaller. The camera pans and zooms. Movement is 4-directional.
- Tile types: floor, wall, door, window, vent opening, terminal, display case, laser line, and outside: ground, street, hedge, climb point, van.
- **Room features** are furniture inside the building, terrain as hedges are outside, not obstacles for section 5. **Tall** features (a column, a free-standing partition, a sculpture on a plinth) block movement and sight. **Low** features (a bench, a display island) and **rope barriers** block movement but not sight. Every mover walks round them, guards and night staff included; the Acrobat steps over benches and ropes, but not display islands, which are glass. They are never evidence, make no noise and offer no actions.
- The map is the whole site: the building, the grounds around it and a strip of street. The crew starts at the van on the street and the van is the only way out.
- **The van is a safe space**, the start and the end of the heist. Thieves may share van tiles, so the whole crew fits. A thief in the van is never seen and never arrested. The van blocks sight like a wall for guards and cameras, so nobody sees into it or through it. Guards never step onto van tiles and walk round the van. The Muscle can drag a body into the van, where it is hidden: nobody sees into the van, so a body there is never evidence (3.5). The van has no lock or other action.
- Doors are **mechanical** or **electronic**, and open, closed or locked. A closed door closes again behind a thief who passes. A guard who walks through a closed door leaves it standing open. A door standing open stays open until a thief closes it (1 AP, quiet, from next to it, with nobody in the doorway). Closed doors block vision; open doors do not.
- **Windows** sit in the outside walls, about three per floor, as extra ways in. A shut window blocks movement and sight for everyone. Any thief next to one can break it: 1 AP and loud (3.4), so guards in earshot come to investigate. A broken window stays open for the rest of the heist: anyone, guards included, walks and sees through it. A broken window is not evidence (Andy, #228).
- **Gallery doors** lead between the public rooms: galleries and the lobby. They start the heist closed and are flung open once when the alarm starts (3.6); a thief may close one again. Doors to security rooms, vaults, stores and the outside are not gallery doors and stay as they are.
- What the player can see is covered in 3.10.

### 3.2 Turn structure
1. **Player phase.** Each thief has 2 action points (AP). The player may act with thieves in any order and interleave them. A move costs 1 AP and covers up to the thief's move range. Skills cost 1 AP unless stated.
2. **Security phase.** Guards advance along their patrols, cameras rotate, lasers toggle, timers tick. All of it animates at once.

**The night clock.** The day shift arrives a set number of turns after the heist begins. The count is on screen from the first turn. It starts at 30 for a full-size museum and is tuned by map size. When it reaches zero the alarm starts (3.6), exactly as if the crew had been caught. This is what makes waiting cost something: standing still until a patrol passes is always allowed, and always spends the night.

**Travel orders.** To keep long walks short, the player can click a distant tile and the thief keeps walking toward it over as many turns as it takes, along the same safe route a normal move preview would use. Turns pass automatically, security phases included, while every thief is either travelling or has been told to wait. Travel stops for everyone, and control returns to the player, the moment anything new appears: a guard or camera comes into view, a footstep ripple shows, a fixture is revealed, noise is heard, or any thief arrives. Travel never steps onto a watched tile and never opens a door. It is a convenience only: it must produce exactly the states the player would reach by making the same moves by hand, and it spends the night clock the same way.

### 3.3 Vision and detection
- Guards see a 90 degree cone, 5 tiles long, blocked by walls and closed doors.
- Cameras see a cone 6 tiles long and sweep between two fixed angles on a fixed cycle.
- **Cover.** Tall room features (3.1) hide what is behind them at any range. **Low cover:** the tile directly behind a bench or display island, along a viewer's line of sight, is hidden from a viewer more than 3 tiles away; a viewer within 3 tiles sees over it. A thief hides behind a bench, never on it: standing on one never hides them. There is no crouch action. Cover applies to every viewer, guards, cameras and the crew alike, so a covered tile is simply not tinted, and the forecast and move previews agree.
- Detection is checked on every tile a thief steps through and on every tile a guard steps through. No end-of-turn-only checks.
- A thief in a watched tile is **seen**. What happens depends on distance:
  - **Close look** (a guard within 2 tiles): the alarm starts (3.6).
  - **Surprise cuts both ways:** if the crew could not see that guard a moment before (3.10), as when it comes through a door or a thief steps through one into its view, the close look is a glimpse instead. The guard is startled: it spends its benefit of the doubt and gets no close look until its next security phase starts, when it looks again and then comes to look. A thief still within 2 tiles in its view then gets the close look; one that has slipped away does not. A guard that has already given the benefit of the doubt starts the alarm (second sighting) (Andy, #218).
  - **Glimpse** (a guard 3 to 5 tiles away): that guard becomes suspicious and, in its next security phase, walks to where it saw the thief and looks around for one turn (the same investigate behaviour as noise). If nothing else happens it returns to patrol.
  - **Second sighting:** each guard gives the benefit of the doubt once per heist. Any later sighting by that guard, at any distance, starts the alarm.
  - **Cameras** cannot walk over. A camera sighting sends the nearest guard to investigate and uses up that guard's one glimpse.
- A suspicious guard is marked on the board, with the tile it is heading for.
- The UI tints every currently watched tile. A toggle shows every tile that will be watched at any point during the next security phase. Both cover only the guards and cameras the crew can currently see. Move previews route around watched tiles and warn in amber if they cannot.

### 3.4 Noise
- Loud actions emit noise with a radius in tiles: force a door 6, break a window 6, smash a case 5, knock (any thief, 1 AP, at own tile) 4.
- Each guard within the radius switches to **investigate**: walks to the source, looks around for one turn, then returns to patrol.
- Noise never starts the alarm by itself. It is both a risk and the universal distraction.

### 3.5 Evidence
A guard or camera that sees any of these starts the alarm:
- an empty frame or smashed case
- an unconscious guard
- a forced door

A picked lock, a looped camera and a forged swap leave no evidence. A body hidden in the van is not evidence (3.1).

### 3.6 Alarm
- The alarm is global and does not reset. It starts when a guard or camera raises it (3.3, 3.5), when the night clock runs out (3.2), or when a wired fixture's third fumble in a row trips it (3.11). Every trigger starts it the same way, so a new trigger is one more entry in the list, and anything that reacts to the alarm reacts to all of them.
- The guards fling every gallery door open in the first security phase after the alarm starts, whatever started it, and those doors stay open (3.1). The next-turn toggle (3.3) shows what guards will see through them.
- All guards switch to **hunt**: move 4 tiles per turn toward the last place any guard or camera saw a thief. With no sighting they sweep toward the target room, then the doors and windows to the outside (#228).
- Hunting guards still hear noise (3.4): they keep hunting but head for it, so a knock can lure them away.
- A hunting guard that ends a step next to a thief it can see **arrests** that thief, who is removed.
- **The police arrive** a set number of turns after the alarm starts. The count is shown on screen. It starts at 10 for a full-size museum and is tuned by map size. When it reaches zero, the **getaway chase** starts if the thief holding the target is within 6 steps of the van (vaulting hedges counts as a step): every thief outside the van within that distance runs for it, one at a time, the holder last, and every thief farther away is arrested. Each run is the "Run for the van" mini-game (3.11) with no retry: the thief makes the van or is arrested. The holder making it wins the heist; the holder caught loses it (3.7). Otherwise, with nobody holding the target or the holder too far to run, every thief not in the van is arrested and the heist is lost.
  - The chase ships behind its own feature switch, off by default. With it off, the police arriving arrests every thief not in the van and the heist is lost, as before the chase. A replay records whether the chase was on.
- Before the alarm, being seen never causes an arrest. It leads to a glimpse or to the alarm (3.3).

### 3.7 Winning and losing
- **Win:** the thief holding the target reaches the van, even a van tile another thief already stands on. The heist ends at that moment. If the alarm is running, thieves not in the van count as arrested for score; if it is not, they are assumed to walk back.
- **The van is safe (3.1).** Thieves in the van are never seen or arrested, by guards, by hunting guards under the alarm, or when the police arrive.
- **Lose:** every thief is arrested before the target is taken, or the thief holding the target is arrested before reaching the van.
- The police arriving ends the heist (3.6): won if the holder makes the van in the getaway, otherwise lost. A win by the getaway scores less (3.9).
- An arrested thief who is not holding the target does not end the heist. They cost score.

### 3.8 Loot
- The target is **light** (a painting) or **heavy** (a sculpture).
- Heavy: Muscle carries at full speed. Anyone else moves 2 and cannot use vents. Acrobat cannot carry heavy at all.
- A thief carrying loot cannot use skills.
- The target can be handed to an adjacent thief for 1 AP. It cannot be dropped.
- Each target is an invented artwork with a generated image, title and artist (section 8).

### 3.9 Score
`loot value − turns taken × t + ghost bonus (alarm never started) − penalty per arrested thief − getaway penalty (won in the getaway chase, 3.6)`. Constants live in the tuning file. Best score is stored per team per museum in local storage.

### 3.10 What the player knows
- **Before the heist** the crew has a basic floor plan: rooms, walls, the doors to the outside and which room holds the target. The grounds and street are fully visible from the start, including any security out there.
- **The plan can be incomplete.** Each museum leaves some fixtures off the plan (a camera, a laser line, a locked door, a room feature), more of them at higher difficulty. Guards and their routes are never on the plan.
- **Seeing into a room** (any thief has line of sight) scopes it out for the rest of the heist: its layout and fixtures stay shown, and so do the guards and night staff inside it, moving live, wherever they stand in it (a column or partition no longer hides them) and even with no thief left to see them, including after the thief who scoped it is arrested (Andy, #183). A doorway counts as part of the rooms it opens into.
- **Guards** elsewhere are shown only while a thief can see them. When a guard leaves sight, or walks into a room nobody has scoped out, a marker stays where it was last seen.
- **Footsteps:** a guard the crew cannot see, who moves during the security phase within 8 tiles of any thief, leaves a footstep ripple on the tile where it stopped. The ripple shows position only, not facing or route, and fades at the end of the next player phase. A guard standing still makes no sound.
- **Moving into the unknown:** a move is judged on what the crew knows. The move preview and the click route through tiles where nothing the crew knows of stands. If a guard, night staff or fixture the crew has not seen is on the path, the thief stops on the last free tile before it, the move still costs its AP, and the log names what stopped them once they can see it. Running into something unseen is a discovery, never a free probe (Chaya, on #141).
- **Peeking:** a thief next to a closed door can spend 1 AP to look through it without opening it. This shows what they would see from the doorway, and the room behind it is scoped out for good, guards included. Peeking never exposes the thief.
- **Revealing more:** the Hacker at the security room terminal shows every guard while they stay there. The Grifter can walk ahead and scout in disguise.
- The simulation always holds the full truth. One function in `src/sim` returns the player's view of a state, and every renderer and preview uses it. Bots can be given either view.

### 3.11 Mini-games
- **Five quiet skills open a short mini-game** (2 to 10 seconds, mouse or keyboard) before they happen: picking a mechanical lock (set the pins), opening a display case (work the dial), taking the target (lift it level), the Hacker's first use of a terminal each time she sits down (route the signal; staying on never asks again), and the Forger's swap (check the fake). Moving, knocking, peeking, hand-offs, smashing, forcing, subduing, dragging, vents and lasers never have one.
- **Skill only.** Each puzzle comes from the museum seed and the fixture, so the same fixture is the same puzzle for everyone on the daily heist. No roll decides the outcome (pillar 1).
- **A fumble costs only real time.** The board is frozen while a mini-game is open. A fumble is a missed attempt: it costs no AP, no turn and no noise. The player retries the same puzzle, with a slightly wider window, until they win, and cannot walk away once started. When they win, the action happens and costs its usual AP.
- **Wired fixtures carry the risk.** Hacker terminals are always wired to the alarm. The target's display case and frame are wired on normal and hard difficulty. Mechanical locks are never wired. Wiring is drawn on the plan, and the info card says "Wired: third fumble trips the alarm" before the player commits. On a wired fixture, the third fumble in a row trips the alarm (3.6). The player still finishes the mini-game and the action still happens. Winning resets the count. The three-fumble rule is the same on every difficulty.
- **Difficulty** sets how hard the puzzles are, which fixtures are wired, and whether taking the target has a mini-game (not on easy). Taking a heavy target is one level easier for a thief who carries heavy loot at full speed (the Muscle's wide marks) and one level harder for anyone else. Its numbers live in the tuning file.
- **Setting:** On (the default), Relaxed (no timer, wider windows) or Off (every attempt is clean). Off never changes the score; the share line says "steady hands" (section 7).
- The simulation never measures time. An action records how many fumbles came before the win, so replays stay exact and bots play as before.

## 4. Crew

Pick 3 of 6. Every thief can move, knock, peek through a door (3.10), open unlocked doors, close open doors (3.1), smash a case (loud), and carry.

| Thief | Move | Skills | Cost |
|---|---|---|---|
| **Muscle** | 3 | Subdue an adjacent guard who cannot see them. Force a mechanical door (loud). Carry heavy loot at full speed. Drag a body at move 2. | Slow. Their solutions create noise and evidence. |
| **Safecracker** | 4 | Pick a mechanical lock silently (2 AP, so a whole turn standing at the door). Open a display case silently; the case holding the target takes 2 AP, a whole turn at the case. | Picking leaves them exposed at the door for a full security phase, and opening the target's case at the case. No answer to anything electronic. |
| **Forger** | 4 | Swap the target for a fake (2 AP), quietly opening a display case as part of the swap. The frame or case is then not evidence. | The swap takes a whole turn at the frame. One fake per heist. |
| **Hacker** | 4 | At a terminal: loop one camera, open or lock one electronic door, or switch off one laser line, among devices wired to that terminal. At the security room terminal: show every guard on the map. | Effects last only while the Hacker stays at the terminal and spends 1 AP per turn. |
| **Acrobat** | 5 | Pass through lasers. Travel through vents. Climb at a marked climb point to reach a skylight and drop in. Once inside, unbolt a locked mechanical door to the outside from the inside: 1 AP, quiet, no evidence, so the crew outside can walk in (Andy, #228). | Cannot carry heavy loot. |
| **Grifter** | 4 | In staff disguise: guards and cameras ignore them. Chat: an adjacent guard stays put and faces the Grifter through the next security phase. | Disguise ends for good if seen carrying loot, or when the alarm starts. Cannot open anything locked. |

A subdued guard stays down for the rest of the heist. A fake fools every guard and camera for the rest of the heist.

## 5. Obstacles and their answers

Every obstacle has at least two clean answers from different thieves, plus a fallback anyone can use. New obstacles must fill in this table before they are built.

| Obstacle | Clean answers | Fallback |
|---|---|---|
| Camera | Hacker loops it. Grifter walks through. | Time the sweep. |
| Laser line (toggles on a cycle) | Acrobat passes. Hacker switches it off. | Time the cycle or go round. |
| Mechanical locked door | Safecracker picks it. Acrobat unbolts a door to the outside from the inside (Andy, #228). | Muscle forces it: loud, and evidence. |
| Window (shut, in an outside wall) | None: an exception to the two-answer rule (Andy, #228). A window is an extra way in, never the only one, so there is nothing to beat. | Anyone breaks it: loud, but not evidence. |
| Electronic locked door | Hacker opens it. Acrobat bypasses by vent. | Go round. |
| Guard | Muscle subdues. Grifter chats. | Knock to draw them off. |
| Display case | Safecracker opens it. Forger's swap opens it. | Smash: loud, and evidence. |
| Empty frame | Forger's fake. | Be gone before a patrol passes. |
| Heavy target | Muscle carries. | Anyone else at move 2. |
| Night staff (a cleaner or maintenance worker on a fixed loop; blocks their tile, sees and hears nothing) | None: an exception to the two-answer rule (Andy, 18 December). Staff are neutral, not security, so there is nothing to beat, only a tile to get past; no thief needs a skill or AP for them. They walk through doors and leave them as they found them. If they become witnesses (#52), the Grifter's chat and the Muscle's subdue are the proposed answers. | Wait for them to pass, or go round. |

No fallback ever needs a mini-game (3.11): the loud answer is always certain.

## 6. Museums

### 6.1 Hand-made
Three museums in a plain text format (one character per tile plus a small block for patrols, wiring and cycles). They double as the tutorial: the first teaches moving, cones and noise; the second cameras, lasers and evidence; the third has two full routes and needs a real crew decision.

### 6.2 Procedural
1. Lay out the building from a seed so that it reads as a real museum, never as a grid of similar boxes:
   - Start from a circulation skeleton: a lobby, one or two long corridors and a large central hall or atrium that rooms hang off.
   - Mix room sizes on purpose: a few large galleries, several medium rooms, and small service rooms (stores, cloakroom, security, kitchen) tucked between them. No two neighbouring rooms the same size.
   - Give rooms a purpose and a name, and put them where a museum would: public rooms near the lobby, the vault and archive deep inside, the loading dock on the service side.
   - Make the outline irregular: a notch, a wing or a courtyard.
   - Place the target in a room far from the entries.
2. Add the grounds and the ways in. Surround the building with 4 to 6 tiles of grounds and a street along one side. Add 2 or 3 ways in on different sides: a watched front door, a locked service door, and a climb point leading to a skylight (Acrobat only). Set about three windows per floor in the outside walls, never into the target's room. Offer 2 or 3 van positions on the street, each closer to a different way in. Put at least one obstacle outside (a door camera, a perimeter guard, a lit patch under a lamp) so the approach is a decision, not a walk. **Guards keep clear of the van and the doors to the outside**, in hand-made museums too: no guard ever watches a tile within 3 of the van, so the crew can always step out; no guard ever watches the tiles just inside a door to the outside, so one step in from the grounds is never seen; and no guard watches such a doorway itself on more than half the turns. Each window counts as a door to the outside for these limits, so one step in through a broken window is never seen either (#228). Inner doors have no such limit: guards may patrol right past them. A perimeter guard walks the far side of the building, by the service door, never between the van and the front door (Andy, #224).
3. Build a graph: rooms are nodes, connections are edges, each edge lists its obstacles.
4. Give each route from a way in to the target a different mix of obstacle types.
5. **Viability check.** For each of the 20 trios, test whether some path from a van position to the target and back exists where the trio has a clean answer to every obstacle. Keep the museum only if between 6 and 14 trios pass, every thief appears in at least two passing trios, and passing trios use at least two different ways in.
6. **Bot confirmation.** A search bot plays a sample of passing trios in the real simulation and must win. A mismatch between the graph check and the bot is a bug to report, never to hide.
7. **Plan omissions.** Choose from the seed which fixtures, room features included, are left off the crew's floor plan (3.10): none in the tutorial museums, up to three in generated ones. An off-plan room feature never closes the only way between two doors of its room, so finding one means a detour, not a dead end. The viability check always uses the full truth.

### 6.3 Seeds
- **Daily heist:** seed from the UTC date, the same museum for everyone.
- **Random museum** button.
- `?seed=` and `?crew=` URL parameters load any museum and team directly.

### 6.4 Tonight's complication (stretch)
A museum can carry one complication, chosen from the seed. Hand-made museums have none.

- **Always announced.** The complication is shown on the case-the-joint screen before the crew is picked, with its timing, for example "Private viewing tonight. Guests expected at the front door on turn 14." It is never sprung mid-heist (pillar 1).
- **Part of the seed.** The same museum always has the same complication, so the daily heist is identical for everyone.
- **Counted in the viability check.** The check in 6.2 step 5 and the bot confirmation run with the complication in force, so a museum is kept only if enough trios can still win.

**Private showing** (the first one to build):
- On the announced turn a VIP and one escort guard enter by the front door and walk a fixed route to the target room. The route is drawn on the plan. They stay for a few turns, then leave the same way.
- The escort is an ordinary guard. The VIP sees with a guard's cone and reacts to thieves and evidence as a guard does, but never investigates or hunts: on a glimpse the escort investigates in their place.
- The VIP can tell a fake. A forged swap that the VIP sees counts as evidence (3.5) and starts the alarm. Nobody else can tell.
- The VIP cannot be subdued. The Grifter's chat works on the VIP as on a guard.
- All numbers (arrival turn, length of stay) live in the tuning file.

Later complications, not yet designed: a new guard on an unfamiliar route, a power cut.

## 7. Screens

1. **Title.** Daily heist, random museum, the three tutorial museums.
2. **Case the joint.** The floor plan as a flat blueprint showing only what the crew knows (3.10), with the target piece beside it. Pick three thieves and where to park the van.
3. **Heist.** The 3D board with pan and zoom, a blueprint minimap, crew bar with AP, an info card for the selected thief (section 8), turn counter, the night clock (3.2), travel orders (3.2), next-turn toggle, end turn, undo for the current thief's last move if nothing was revealed.
4. **Debrief.** Score, how it went, "N other crews can pull this off", and a copyable share line, for example `Questionable Provenance #12 · Muscle / Forger / Hacker · 14 turns · ghost`. A heist played with mini-games off (3.11) ends the line with ` · steady hands`; the score is the same.

Desktop with a mouse only. No accounts, no backend, no network calls.

## 8. Look and sound

A working example of this direction is in `reference/art-style-mockup.html`. Match its feel; do not copy its code.

- **Style options:** the mockup switches between four directions with keys 1 to 4. Blueprint is the chosen one unless Andy says otherwise.
- **View:** real 3D seen from a fixed three-quarter angle with no perspective distortion. Drag or use the keyboard to pan, scroll to zoom.
- **The sheet:** the whole museum sits on a navy blueprint sheet with a drafting grid, off-white linework, dimension lines, room names and a title block.
- **Rooms stand up when seen.** A room the crew has not seen is only a drawing on the sheet, labelled "not surveyed". When a thief sees into it, its walls rise from the sheet as an off-white paper model and its contents appear.
- **Cutaway:** walls nearest the camera are low stubs, so no tile is ever hidden.
- **The crew's notes:** handwritten amber annotations on the sheet. Amber also marks watched tiles and warnings. Red appears only for lasers and the alarm.
- **Thieves and guards on the board:** small people with rounded heads and limbs, flat-shaded, with no outline. Each thief has a body colour, a build and one prop that identifies them (the Forger's beret and poster tube, the Muscle's duffel bag), plus a caper-style eye mask; faces are painted on as a texture, not modelled. Guards are slate blue with a cap and a torch that casts warm light. Movement is a simple stride cycle, not detailed animation. Each figure is a handful of merged meshes, so a full museum stays cheap to draw.
- **Crew portraits:** off the board (crew pick, the info card, the crew bar), each thief is a detailed illustrated portrait drawn in code: an ink outline, two-tone shading, a face of their own, hair and costume detail, in the same colour, build and prop as their board figure. The crew is three women (Forger, Hacker, Acrobat) and three men (Muscle, Safecracker, Grifter), each with a name and a one-line tagline: Hollis Brack, Muscle ("Solves problems. Creates new ones."); Augustin Pell, Safecracker ("Patient. Visible while being patient."); Odile Vance, Forger ("Leaves the wall as she found it. Nearly."); June Okafor, Hacker ("Works from a chair. Must stay in it."); Priya Lark, Acrobat ("Never uses a door if a ceiling will do."); Desmond Quayle, Grifter ("Looks like he works here. He does not.").
- **Info card:** selecting a thief fills a card along the bottom of the heist screen, in off-white paper with ink text so it stands apart from the navy sheet. It shows the portrait, name, role, tagline, AP left and move range, and one icon tile per action with its AP cost, a mark for loud actions, and a dashed outline when the action is not possible where the thief stands. On the paper card, burnt orange stands in for amber.
- **Props:** a small kit built from simple shapes in the wall and slate colours: plinth, bench, display case, rope barrier, plant, security desk.
- **Light:** flat-shaded surfaces, soft shadows, one warm key light, a spotlight on the target.
- **Tone:** a playful caper. Nobody gets hurt, guards are "subdued" and thieves "arrested", and the humour is dry rather than zany.
- **Type:** one drafting or monospace face for labels, set small and in capitals. Copy is terse, in the voice of a planner's margin notes with the odd wry aside.
- **The artwork:** each museum's target is an invented piece, generated from the seed and drawn in code in one of several distinct styles (for example hard-edge geometry, colour fields, line studies, a simple figurative sculpture silhouette). It gets an invented title, artist, year and a one-line catalogue note. No real artworks or artists. Generated pieces hang on every gallery wall, so the artwork and the crew are the only saturated colour on screen. The target also appears on the case-the-joint screen and large on the debrief.
- **Collection wall:** stolen pieces are kept in local storage and shown as a gallery from the title screen. Each piece carries a provenance line recording the museum, the crew and how it went, for example "Provenance: Halloran Gallery. Acquired in 14 turns by Muscle, Forger and Hacker. No witnesses."
- **Motion:** moves tween along their path, cones sweep smoothly, the alarm changes the whole palette. Footsteps are rings spreading on the sheet.
- **Close calls:** when a guard's move passes within 2 tiles of a thief without seeing them, that guard's move slows and the camera eases in. Polish phase only.
- **Sound:** synthesized in the browser. Soft ticks for moves, a low room tone, distinct cues for noise, seen and alarm. A mute button.
- **Not allowed:** emoji, stock UI kits, gradient buttons, generated bitmap art, placeholder text in the shipped build.

## 9. Architecture

- **Stack:** TypeScript, Vite, three.js for the heist view, HTML and CSS for all interface, Canvas 2D for generated artwork and the sheet texture, GSAP for tweens, ZzFX for sound, Vitest, Playwright for screenshots. No game engine.
- `src/sim/` — rules only. No DOM, no `Math.random`, no clock. One entry point: `step(state, action)` returns the new state and a list of events. State is plain serializable data. Randomness comes from a seeded generator stored in state.
- `src/sim/mechanics/` — one file per obstacle and per thief, registered with the core, so parallel agents do not edit the same file.
- `src/sim/tuning.ts` — every number in sections 3 and 4.
- `src/gen/` — museum generator and viability check.
- `src/bots/` — replay bot, search bot, random bot.
- `src/render2d/` — the flat top-down view: the agents' test surface and the fallback.
- `src/render3d/` — the three.js view. Both views implement one board-view interface, defined as types in `src/board-view.ts`, so the rest of the app cannot tell them apart; `?view=2d` forces the flat one.
- `src/ui/` — input, screens, sound. Views and interface consume events and never change state.
- `tools/` — command line: play a seed headless, run a tournament, print a museum as text, print a generator report, capture screenshots.

## 10. How agents prove their work

- **Determinism test:** the same seed and action list always produce the same final state hash.
- **Random-bot fuzz:** thousands of random heists per run with invariants checked every step (no thief in a wall, AP never negative, no exception, every heist ends).
- **Replays:** any heist exports as seed, crew and action list in one string, and loads from the URL. Every bug report includes one.
- **Text rendering:** agents inspect a museum or a game state as characters in the terminal without a browser.
- **Tournament report:** win rate and median turns per trio across a few hundred generated museums. Flags any trio that passes on more than 80 percent or less than 10 percent.
- **Screenshot review:** a script captures each screen at fixed seeds. The agent reads the images against section 8 and lists what it fixed.
- **In-game tuning panel** (debug flag): live sliders for the tuning file.

A task is done when its tests pass, the fuzz run is clean, and the agent's report includes the evidence above that applies.

## 11. Open questions

- Hosting: GitHub Pages is the working assumption. Which account or organization is not settled.
- Whether the Grifter survives balance testing, or the crew drops to five.
