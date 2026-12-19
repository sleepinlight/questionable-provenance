// Checked-in wins for every hand-made and saved museum, by museum id. Not
// loaded by the game. npm test replays each one on every pull request, and
// that is the merge gate for winnability (#195): a museum is winnable while a
// replay here still wins it. A new museum needs at least one win here.

/** A win on museum 1: the Safecracker comes in by the front door between the lobby guard's laps, cracks the case while the gallery guard is round the sculpture, and walks back the same way. */
export const MUSEUM_1_WIN =
  'qp1~museum-1~MSF~Smove.pEEEE_Smove.pESSS_end_Smove.pSSES_Smove.pSSS_end_end_Smove.pWSSW_Smove.pWSS_end_Smove.pSWSS_Smove.pEES_end_Scrack.a15-18_end_Smove.pNW_Stake_end_end_Smove.pW_end_end_Smove.pNNEN_Smove.pNNEE_end_Smove.pNNEN_Smove.pNNNW_end_Smove.pNNNN_Smove.pNWWW_end_Smove.pW';

/** A ghost win with the Forger: she takes the Safecracker's way in and swaps the piece for her fake. */
export const MUSEUM_1_FORGER_GHOST =
  'qp1~museum-1~MSF~Fmove.pEEEE_Fmove.pSSS_end_Fmove.pSSES_Fmove.pSSS_end_end_Fmove.pWSSW_Fmove.pWSS_end_Fmove.pSWSS_Fmove.pE_end_Fswap_end_end_end_Fmove.pW_end_end_Fmove.pNNEN_Fmove.pNNEE_end_Fmove.pNNEN_Fmove.pNNNW_end_Fmove.pNNNN_Fmove.pNWWW_end_Fmove.pW';

/** The alarm starts and the crew still escapes: the Safecracker waits with the piece in the gallery's east corner until the night clock runs out, lets the hunt pass him on its way to the cabinet, then walks out through the lobby. */
export const MUSEUM_1_ALARM_ESCAPE =
  'qp1~museum-1~MSF~Smove.pEEEE_Smove.pESSS_end_Smove.pSSES_Smove.pSSS_end_end_Smove.pWSSW_Smove.pWSS_end_Smove.pSWSS_Smove.pEES_end_Scrack.a15-18_end_Smove.pNW_Stake_end_Smove.pW_Smove.pNNWW_end_Smove.pNNNE_Smove.pEEEE_end_Smove.pEEEE_Smove.pESSS_end_end_end_end_end_end_end_end_end_end_end_end_end_end_Smove.pNNNW_Smove.pWWWW_end_Smove.pNNWN_Smove.pNNNE_end_Smove.pNNNN_Smove.pNWWW_end_Smove.pW';

/** Museum 2, front door: the Muscle forces it and crosses the colonnade between camera sweeps, the Grifter follows, the Muscle subdues the print room guard from behind and the Grifter smashes the case. */
export const MUSEUM_2_FRONT =
  'qp1~museum-2~AGM~Mmove.pWW_Mmove.pSSS_end_Mmove.pWWW_Mforce.a11-5_end_Gmove.pSSSW_Mmove.pSSS_Mmove.pSSS_end_Gmove.pWWWS_Mmove.pWWS_Mmove.pSEE_end_Gmove.pSSSS_Gmove.pSWWS_Mmove.pS_end_Gmove.pSEEE_Gmove.pSSSS_Mmove.pESS_Mmove.pSWS_end_Gmove.pWSSE_Gmove.pSSE_Mmove.pSEE_Msubdue.a13-19_end_Gsmash.a13-21_Gtake_end_Gmove.pNNWW_Gmove.pNNN_end_Gmove.pE_end_end_Gmove.pNNNW_Gmove.pWWN_end_end_Gmove.pNENN_Gmove.pNNEN_end_Gmove.pNNNN_Gmove.pEEE';

/** Museum 2, service door: the Safecracker picks it, the Muscle subdues the gallery guard and the print room guard, the Grifter smashes the case. */
export const MUSEUM_2_SERVICE =
  'qp1~museum-2~GMS~Smove.pEEES_Smove.pSS_end_Gmove.pEEEE_Gmove.pESS_Mmove.pEEE_Mmove.pSSS_Spick.a19-5_end_Gmove.pSSSS_Gmove.pSSSW_Mmove.pESS_Mmove.pSSS_end_Gmove.pWSSE_Gmove.pSEEE_Mmove.pSWW_end_Gmove.pEESS_Gmove.pSWWW_Mmove.pS_Msubdue.a17-12_end_Gmove.pWWWW_Gmove.pWWWW_Mmove.pSEE_Mmove.pEEE_end_Gmove.pWSSE_Gmove.pSSE_Mmove.pESS_Mmove.pSSW_end_Mmove.pWWW_Mmove.pWWW_end_Mmove.pWWW_Mmove.pWWS_end_Mmove.pSEE_Msubdue.a13-19_end_Gsmash.a13-21_Gtake_end_Gmove.pNNWW_Gmove.pNNNE_end_Gmove.pEEEE_Gmove.pEEEE_end_Gmove.pEEEN_Gmove.pNNWW_end_Gmove.pWWWW_Gmove.pNNNN_end_Gmove.pNNEE_Gmove.pNNNN_end_Gmove.pNWWW';

/** Museum 2 without the Muscle: the Safecracker picks the front door, the Hacker cuts the laser from the colonnade terminal while the Safecracker and the Grifter cross the gallery, the Grifter smashes the case and the Safecracker carries the piece out after the night clock runs out. */
export const MUSEUM_2_NO_MUSCLE =
  'qp1~museum-2~SGH~Smove.pSSSW_Smove.pWW_Gmove.pSSSW_Gmove.pWW_end_Spick.a11-5_Gmove.pWSSS_Gmove.pSSSW_end_Gmove.pWSSE_Gmove.pEES_end_end_Smove.pSSSS_end_Gmove.pSSSW_Gmove.pSSEE_Hmove.pSSSW_Hmove.pWWWW_end_Gmove.pESSS_Gmove.pNW_Hmove.pSSEE_Hcut.a12-14_end_Smove.pSSW_end_Hcut.a12-14_end_Smove.pWSSE_Smove.pEESS_Hcut.a12-14_end_Smove.pSSWS_Smove.pSEE_end_end_end_end_end_end_end_end_end_end_end_end_Gmove.pWS_end_Gsmash.a13-21_Hcut.a12-14_end_Smove.pSS_Stake_end_Smove.pNNWW_Smove.pNNNE_end_Smove.pNNNW_Smove.pWWN_end_Smove.pNENN_Smove.pNNEN_end_Smove.pNNNN_Smove.pEEE';

/** Museum 2 without the Muscle and without the alarm: the Safecracker picks the service door, the Grifter chats the print room guard round to face him, and the Forger swaps the fake in behind the guard's back, so the case is never evidence. */
export const MUSEUM_2_CHAT_SWAP =
  'qp1~museum-2~GSF~Smove.pEEEE_Smove.pSSS_Fmove.pEEES_Fmove.pS_end_Gmove.pEEEE_Spick.a19-5_Fmove.pSSSS_Fmove.pSSSW_end_Gmove.pESS_Fmove.pWSSE_Fmove.pEESE_end_Gmove.pSSSS_Fmove.pEESS_Fmove.pSWWW_end_Gmove.pSSSW_Fmove.pWWWW_Fmove.pWWWW_end_Gmove.pWSSE_Fmove.pWSSE_Fmove.pE_end_Gmove.pEESE_Gmove.pEESS_end_Gmove.pSWWW_Gmove.pWWWW_end_Gmove.pWWWW_Gmove.pWSSE_end_Gmove.pSSS_end_Gmove.pNN_Gchat.a13-19_Fmove.pE_end_Gchat.a13-19_Fmove.pSSS_end_Gchat.a13-19_Fswap_end_Fmove.pNNNW_end_Fmove.pWWNN_Fmove.pNEEE_end_Fmove.pEEEE_Fmove.pEEEE_end_Fmove.pENNW_Fmove.pWWWW_end_Fmove.pNWNN_Fmove.pNNNN_end_Fmove.pEEN_Fmove.pNNNN_end_Fmove.pWWW';

/** One bot win per saved museum (#191), found by #181's search bot when the museum was saved, with the turn it ends on. */
export const SAVED_WINS: Record<string, [replay: string, turn: number]> = {
  'afternoon-easy-1': ['qp1~afternoon-easy-1~AFS~Amove.pNNNNE_Amove.pNNNNN_end_Amove.pE_end_end_end_Amove.pNNNEE_Amove.pNNNNN_end_Amove.pWWW_Acrawl.a12-6_end_Amove.pS_Asmash.a11-7_end_Atake_Amove.pN_end_Acrawl.a18-6_Amove.pEEESS_end_Amove.pSSSSW_Amove.pWSSWS_end_Amove.pSSSSS_Amove.pSSS', 11],
  'afternoon-hard-1': ['qp1~afternoon-hard-1~AFS~end_Amove.pEE_end_Smove.pESS_Smove.pESSW_end_Amove.pSSSSW_Smove.pWWSS_end_end_Amove.pSSSS_Smove.pSSWS_end_Amove.pSESSS_Smove.pEESS_Smove.pSWWW_end_Smove.pWWWW_Smove.pW_end_Smove.pW_end_Spick.a13-14_end_Smove.pSS_Ssmash.a13-16_end_Stake_end_end_Amove.pNNNW_Smove.pNNN_end_Smove.pEE_end_Smove.pEE_end_Amove.pNNNNN_Smove.pEE_end_Amove.pNNNN_Smove.pEE_end_Smove.pE_end_end_Smove.pNNW_end_end_Smove.pEENN_Smove.pNWWN_end_Smove.pNNNN_Shand.a21-1', 24],
  'afternoon-normal-0': ['qp1~afternoon-normal-0~AFH~Amove.pNNNNE_Amove.pEEEE_end_Amove.pEE_end_Amove.pEE_end_Amove.pEENNN_Amove.pNNWWN_end_Amove.pNNEEE_Amove.pE_end_Amove.pEE_end_Amove.pEE_end_Amove.pEE_end_Amove.pEE_end_Amove.pEE_end_Amove.pENNNN_Amove.pNE_end_Acrawl.a22-9_Amove.pN_end_Asmash.a21-8_Atake_end_Amove.pS_Acrawl.a28-8_end_Amove.pSSSWS_Amove.pSSWWW_end_Amove.pWWWWW_Amove.pWW_end_Amove.pWW_end_Amove.pWW_end_Amove.pWSSEE_Amove.pSSS_end_end_end_Amove.pSSESS_Amove.pSSWWW_end_Amove.pWW_end_Amove.pWWWWW', 24],
  'quick-easy-0': ['qp1~quick-easy-0~AFH~Amove.pNNNNN_Amove.pNENNN_end_Amove.pNE_end_Amove.pNNENE_Acrawl.a5-7_end_Amove.pEES_Asmash.a7-9_end_Atake_Amove.pNWW_end_Acrawl.a17-12_Amove.pSWWSS_end_Amove.pWSS_end_end_end_Amove.pSSWSS_Amove.pSSSS', 10],
  'quick-hard-0': ['qp1~quick-hard-0~AGS~end_end_Smove.pESSS_Smove.pESSW_end_Smove.pWWSS_Smove.pSWSS_end_Smove.pSSES_Smove.pSSSS_end_Smove.pWWWW_Smove.pW_end_Amove.pESSSS_Amove.pSSSSW_Gmove.pSSSS_Gmove.pSSSS_Spick.a10-18_end_Smove.pWW_Ssmash.a8-18_end_Stake_Smove.pEE_end_Smove.pNN_Smove.pEE_end_Smove.pEE_end_Smove.pEN_end_Smove.pNN_Smove.pWN_end_Smove.pNN_Smove.pNN_end_end_end_end_end_Amove.pNW_Amove.pES_Gmove.pNNNN_Gmove.pNNN_Smove.pSE_end_Amove.pNW_end_Aknock_Gknock_Gmove.pNE_end_Gknock_Smove.pNN_Smove.pNN_end_Smove.pNN_Smove.pNN', 23],
  'quick-normal-3': ['qp1~quick-normal-3~AFS~Amove.pENNNN_Amove.pNNNNN_Fmove.pE_end_Amove.pN_end_end_end_Amove.pNNNEN_Amove.pNNE_end_Acrawl.a7-6_Amove.pE_end_Asmash.a8-7_Atake_end_Amove.pW_Acrawl.a17-8_end_Amove.pSWSS_end_Amove.pSWSSS_Amove.pSSSES_end_Amove.pSSSSS', 11],
};

/** Every checked-in win, by museum id. */
export const WINS: Record<string, readonly string[]> = {
  'museum-1': [MUSEUM_1_WIN, MUSEUM_1_FORGER_GHOST, MUSEUM_1_ALARM_ESCAPE],
  'museum-2': [MUSEUM_2_FRONT, MUSEUM_2_SERVICE, MUSEUM_2_NO_MUSCLE, MUSEUM_2_CHAT_SWAP],
  ...Object.fromEntries(Object.entries(SAVED_WINS).map(([id, [replay]]) => [id, [replay]])),
};
