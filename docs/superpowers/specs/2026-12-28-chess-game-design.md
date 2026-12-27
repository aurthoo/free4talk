# Free4Talk Chess design

## Intent

Add a casual chess activity that Free4Talk room members can play while talking. The screenshots are the visual and flow reference: a new-game panel, time controls, a room-player list, and an active board with player identities and clocks. This purpose is inferred from the request and is open to correction.

## Goals

- Ship an independently deployable `apps/chess` app and a pure `packages/games/chess` rules package.
- Make a standard, timed, two-player room match the first playable slice.
- Offer 3-, 5-, and 10-minute clocks, with five minutes selected by default.
- Let the OWNER explicitly challenge the sole eligible GUEST; the opponent must accept before the clock starts.
- Show a responsive chessboard, whose turn it is, each player's identity and remaining time, and a clear game result.
- Keep a standalone local preview for development and testing.
- Follow the supplied screenshots' dark surroundings, warm board, and green active/selected accents without copying unlicensed assets.
- Keep game rules deterministic and validate all multiplayer actions at the authoritative session coordinator.

## Non-goals and anti-goals

- Bots are a follow-up stage, not part of the first room-playable release. The later bot stage should expose Easy, Medium, and Hard choices.
- No ratings, accounts, persistent match history, chess variants, monetization, or separate voice/chat controls.
- No claim of server-grade anti-cheat: the Free4Talk OWNER is a client-side authority.
- Do not access `window.parent` from the game, invent host-protocol fields, or copy third-party game code, artwork, fonts, or audio without license review and a notices entry.

## Constraints

- Keep the app, game rules, bridge, multiplayer, and shared UI within the boundaries documented in `docs/architecture/overview.md` and `docs/game-development/standard.md`.
- Use `@free4talk/free4talk-bridge` for host integration and the OWNER-authoritative session coordinator for room state.
- Treat client messages as untrusted. Validate sender, match, phase, turn, move legality, and state revision at the authority; guests do not optimistically change canonical game state.
- Do not promote a guest if the OWNER leaves. End or pause the match with a clear recovery state.
- Design for embedded, narrow, short, touch, and keyboard viewports.
- Review any chess-rules or UI dependency's license before choosing it; record approved third-party code and assets in `docs/licensing/THIRD_PARTY_NOTICES.md`.

## Approaches

1. **Room-player first, bots later (recommended working choice):** build the social room flow and authoritative two-player match first, then add bots as a separate milestone. This matches the Free4Talk setting and delivers the room-player path shown in the screenshots without combining two opponent models in the first release.
2. **Bot first:** deliver a standalone board and difficulty selection quickly, then add room multiplayer. This defers the social room experience that appears central to the screenshots.
3. **Both together:** include room multiplayer and all three bot difficulties in the initial release. This is closest to the complete new-game panel, but expands the first milestone with both multiplayer lifecycle and bot behavior.

The room-player-first sequence is the working choice for planning, based on the request to continue from the recommendation. The user can still correct it while reviewing the plan; this is not authorization to skip plan review.

## Design

### First playable release

The new-game view offers the three clock choices and lists the sole eligible GUEST. Selecting **Play** sends a challenge; the target sees an explicit accept/decline choice. A match requires exactly one OWNER and one GUEST in the validated app roster, matching the existing bridge assignment contract. If the roster contains additional participants, show an unsupported-roster state and disable match actions; do not expand the shared bridge contract in this release. The issuer may cancel a pending challenge, the target may decline it, and it expires after 60 seconds or when either participant leaves the validated app roster. No spectators or concurrent matches are supported.

The game begins only after acceptance, with the OWNER as White and the GUEST as Black; both clocks start with White's first turn. Use standard chess rules and no increment. Provide resign and draw-offer/accept actions; a finished game displays its outcome. Use the selected rules engine's standard draw adjudication; separate manual draw-claim actions are not part of the first release.

The active view shows the board, both player identities, whose turn is active, and both clocks. Orient the board for the local player's color. Provide an accessible click/tap move interaction with keyboard support; drag-and-drop may be added only if it preserves the same accessible path. A new-game action returns to the chooser after the match ends. The room's existing voice and participant controls remain host-owned and outside the chess app.

The first release is one active head-to-head match at a time: the current Free4Talk OWNER plays the sole GUEST and remains the authority; only those two players make chess moves. If a player leaves the validated roster, invalidate the match without awarding a win. If the OWNER leaves, end the match and do not transfer authority. If a GUEST is awaiting snapshot recovery, disable its move input and mark its displayed clock as synchronizing; the OWNER's authoritative clock continues. Resume guest input only after a current OWNER snapshot arrives. Never silently continue from stale guest state.

The OWNER coordinator supplies its current timestamp to game validation and reduction. Do not accept client-reported remaining time as authoritative. The guest may extrapolate a displayed countdown locally from the timestamp in the latest OWNER snapshot, but only the OWNER decides whether a move or timeout is valid.

Standalone preview uses the same deterministic chess rules locally and does not require host initialization. It is a development/preview path, not a separate bot mode.

### Follow-up stage

Add bot opponent selection with Easy, Medium, and Hard levels after the room-player release is stable. Bot moves use the same rules and state transitions as human moves; bot difficulty affects move choice, never legality. Keep bot play local unless a later design explicitly adds it to the room protocol.

### Visual and accessibility direction

Use the screenshots as behavioral and mood references, not as imported assets: dark neutral app surfaces, a warm contrasting board, a restrained green active state, compact player-and-clock rows, and an uncluttered new-game panel. Keep the board square and fluid within its available iframe space. Provide semantic board-square labels, visible focus, sufficient contrast, and usable touch targets; support reduced motion and constrained-height layouts.

## Left to the builder

- Select a maintained chess-rules implementation or write the minimal rules layer only after evaluating correctness, bundle impact, and license. It must support standard move legality and standard draw adjudication.
- Choose original or properly licensed piece visuals; no external artwork is assumed by this design.
- Reuse the existing app, bridge, multiplayer, UI, and testing patterns; add focused Vitest coverage for every rules/state transition and browser coverage for the room flow.
