# 178: error handling

- Built: the router shows one error screen (`src/ui/error.ts`) for uncaught errors, unhandled rejections and a screen that fails to load or start. It takes the broken screen down, shows the page link (the heist's replay so far) to report, and offers Reload and Back to title. It loads with the router, so it still shows when the screen chunks cannot load.
- The heist screen runs `step()` and travel orders through one catch: a throw shows in the message line and nothing is played. A throwing animation jumps the board to the step's result, and the screen always unlocks.
- When the 3D view cannot be built, or its WebGL context is lost, the router reopens the screen with `?view=2d` and a one-line note. The address keeps the replay, so the heist carries on.
- The router makes one guarded store (`src/ui/store.ts`) and hands it to the heist screen and the collection wall.
- Proof: `tests/errors.spec.ts` covers a missing screen chunk, an uncaught rejection, no WebGL, a lost context and blocked storage. All five fail on main and pass here. I checked the heist unlock with a temporary throw injected into `step()` and the flat view's `play()`, for clicks, End turn and a travel order. That patch is not in the PR.
- Surprise: with the fault injected into `step()`, the hover preview throws too, because tile answers call the sim. Hover errors go to the error screen, which is right, but only the click path keeps the screen alive.
- Not done: the fallback to flat isn't remembered across screens, so each new 3D screen tries again. The 3D view still has no restore path after a lost context. We switch instead.
