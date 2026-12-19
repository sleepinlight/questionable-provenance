# #103 Show when the Grifter's disguise is gone, and when chat holds a guard

- Chaya decided the sim gives the views everything they show, so they work out no rules. `heldFacing` in world.ts is now the one loop over the `holds` hook; guard.ts and `playerView` both call it, and `GuardSighting.held` marks a guard held this security phase.
- Always-on abilities are now rules: `ThiefDef.abilities` with an `off(view, thief)` reason, read through `abilityChoices` from the player's view. The Grifter's disguise moved there from the roster's planned list, and `disguiseOff` is the one home for its reasons, shared with `concealed`.
- The card shows Disguise dashed with the reason when it is off; a held guard gets an amber chat bubble in the 3D view, in the same mark system as the "?" over suspicious guards. Log lines for chatting and unmasking.
- Proof: grifter.test.ts checks each reason, a held guard in the view only until its phase ends and never under the alarm, and that the unmasking reason names nobody even when the crew never saw who unmasked him. Screenshots of the card and the bubble.
- Surprise: the card's "Not now:" prefix made the first reasons read twice ("Not now: gone: the alarm is on"), so the reasons are now plain causes.
- Not done: Andy has not picked whether the Grifter's figure drops its lanyard while the disguise is off; that needs the ability status in PlayerView per crew member. The flat view has no held mark.
