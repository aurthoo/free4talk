# Free4Talk Game Development Standard

This document is the engineering baseline for every game shipped through the Free4Talk External App Store. It combines the verified host contract, the repository's app/package boundaries, and implementation lessons from the Free4Talk Chess project.

## 1. Sources of truth

Use these sources in this order:

1. [Official Free4Talk Integration Protocol](https://github.com/daoquangphuong/app-store/blob/main/Integration-Protocol.md) for host messaging and iframe behavior.
2. [Official Before You Start guide](https://github.com/daoquangphuong/app-store/blob/main/Before-You-Start.md) and [Publishing Guide](https://github.com/daoquangphuong/app-store/blob/main/Publish.md) for policy and submission requirements.
3. This repository's bridge and multiplayer package contracts for implementation details.
4. [Free4Talk Chess](https://github.com/aurthoo/f4t-chess) as a feature and architecture reference, not as a requirement to copy its legacy implementation.

If this document conflicts with a newer official host document, the official host document wins. Update this standard and the bridge tests when the host contract changes.

## 2. Repository boundaries

- Every independently installable/deployable game lives in `apps/<game-id>`.
- Reusable deterministic game rules live in `packages/games/<game-id>` when a separate domain package is justified.
- Host integration belongs in `packages/free4talk-bridge`. Game code must not call `window.parent` or implement its own host message listener.
- Shared session transport and authority policy belong in `packages/multiplayer`; game-specific validation and reducers remain in the game domain package.
- Shared UI belongs in `packages/ui`. Use Tailwind CSS and the shared shadcn/ui-style primitives.
- App code must not import source files from another app. Shared behavior must be extracted to a package.
- Each app owns its manifest, Nx project configuration, build configuration, tests, public assets, and isolated `apps/<game-id>/dist` output.
- A game must build without the game catalog. Catalog registration is metadata/linking only and must not bundle another app's runtime.

## 3. Official host contract

### Parent and initialization

- Production parent origin is exactly `https://www.free4talk.com`.
- The app is hosted inside a parent iframe.
- Register the message listener before sending `{ cmd: 'READY' }`.
- The host's initial messages arrive in this order: `ME`, `PARTICIPANT_LIST`, `DISPLAY_MODE`, then inbound `READY`.
- Outbound `READY` means the app integration listener is ready. Inbound `READY` means host initialization is complete. Neither event means that game players have accepted or are ready to start a match.
- Do not send application messages until the host session is initialized.

### Host messages

| Command | Data | Meaning |
| --- | --- | --- |
| `ME` | `{ id, role }` | Current app participant |
| `PARTICIPANT_LIST` | `[{ id, role }]` | Participants who joined this External App |
| `DISPLAY_MODE` | `NORMAL` or `MINIMIZED` | App display state |
| `READY` | — | Host initialization completed |
| `MESSAGE` | Application payload | Peer message |

The documented participant roles are `OWNER` and `GUEST`. The app participant list is not the complete voice-room roster.

### Messaging

- Use `MESSAGE` with `protocol: 'TCP'` for moves, answers, match lifecycle actions, snapshots, acknowledgements, and any state that must arrive reliably and in order while connected.
- Use `protocol: 'UDP'` only for disposable, high-frequency updates that remain safe to lose.
- `to` accepts one participant ID or IDs separated by `|`.
- For inbound messages, use the host-authenticated `from` field as sender identity. Never authorize based on an ID supplied inside the application payload.
- Participant IDs are temporary and room-scoped. Never use them as permanent accounts, cross-room identifiers, or analytics identity.

### Profiles and display mode

- Display participant names and avatars using the official `https://www.free4talk.com/external-app-client.html` profile iframe.
- Do not infer or scrape profile details from undocumented fields.
- When `DISPLAY_MODE` is `MINIMIZED`, mute all game audio output. The app may continue running.
- Respect iframe sizing, focus behavior, visibility changes, and teardown.

## 4. Security and privacy requirements

- Validate both `event.source === window.parent` and the exact configured parent origin for host messages.
- Validate command shape before reading fields; ignore malformed or unsupported messages.
- Treat host-authenticated `from` and the latest validated host participant roster as the identity/authorization boundary.
- Validate application payloads at runtime. TypeScript types are not runtime validation.
- Validate sender membership, role, match/session identity, game phase, turn ownership, action legality, and revision/sequence before changing state.
- Never trust client-supplied scores, winners, terminal outcomes, participant roles, or sender IDs.
- Do not collect personal information or introduce a separate login system.
- Keep diagnostics bounded and privacy-safe: allowlisted event codes and scalar metadata only. Do not record message bodies, participant IDs, profile data, or room/session identifiers.
- Do not add advertisements, subscriptions, paid features, or monetization to an External App. Re-check the official policy before submission.

## 5. Game domain and state architecture

- Keep rules and state transitions deterministic and independent of React, the DOM, and Free4Talk.
- Represent user intent as typed actions. Validate each action at runtime before reducing state.
- Keep canonical game state separate from visual components. The board, cards, animations, and move highlights are projections of canonical state, never the source of truth.
- Prefer immutable state transitions and explicit game phases (for example lobby, pending confirmation, active, paused, finished).
- Make terminal-state rules authoritative and deterministic.
- Keep game-specific rules in the game package; keep reusable host/session mechanics in shared packages.
- Avoid monolithic app entry points. App roots should compose feature components and hooks; isolate domain logic, transport, lifecycle hooks, UI, and utilities in focused modules.

## 6. Multiplayer authority and synchronization

The default casual-game model is OWNER-authoritative because the host assigns OWNER/GUEST and does not promise automatic ownership transfer. This is a trust boundary, not a trusted server: a compromised OWNER client can still forge state.

- OWNER is the session authority for the lifetime of that host assignment. Do not silently elect a GUEST when OWNER leaves.
- Guests send actions to the OWNER; the OWNER validates and applies them, then publishes authoritative snapshots over TCP.
- The authenticated host `from` value is authoritative for sender identity.
- Use a room/session generation identifier, unique message ID, protocol version, and monotonically increasing per-sender sequence or state revision where appropriate.
- Reject wrong-session, wrong-sender, malformed, duplicate, stale, out-of-order, illegal, and phase-incompatible messages.
- Make handlers idempotent. Duplicate delivery must not apply an action twice.
- Guests must not optimistically mutate authoritative shared state unless the game protocol explicitly defines safe prediction and rollback.
- Apply snapshots only after validating the authority, session, schema, and revision. A snapshot should contain enough canonical information to restore rule-relevant state, not only the visual board.
- Request an authoritative snapshot after join/reconnect or detected sequence gaps. Bound automatic retries and expose a clear retry state when recovery is exhausted.
- OWNER departure must pause or end the session according to the game's documented policy. Never manufacture a winner or continue a stale session because the OWNER disappeared.
- Spectators are read-only unless a game explicitly defines and validates another role.
- Match readiness and consent are game-level states. Host `READY` is only integration initialization.

For low-stakes room games, this model is suitable with clear UX and defensive validation. Competitive/rated play, anti-cheat guarantees, durable history, or neutral authority require a trusted backend or host-provided server-side authority; client-side validation alone cannot provide those guarantees.

## 7. Lifecycle and recovery UX

Every multiplayer game must define and test the following states, even if some are combined in the UI:

- Waiting for host initialization.
- Waiting for an eligible opponent.
- Ready to start / awaiting explicit player confirmation.
- Active game and whose turn it is.
- Reconnecting or synchronizing.
- Opponent disconnected / OWNER left.
- Snapshot or transport recovery failed, with a deliberate retry action.
- Finished, including the authoritative result and reason.
- Session invalidated because local identity, role, or participant assignment changed.

When host identity or participant assignment changes, invalidate the previous assignment immediately, disable actions, dispose old subscriptions/timers, and establish a fresh session only after the new host state is consistent.

## 8. UI, accessibility, and responsive behavior

- Use shared Tailwind tokens and shared UI primitives; do not introduce a parallel design system in an individual game.
- Design for the actual iframe viewport, not only a full browser tab.
- Verify narrow mobile widths (including 320px), common phone widths, tablet, desktop, and short desktop heights.
- Keep primary game content visible without requiring avoidable scrolling. Support landscape and constrained-height layouts where relevant.
- Provide keyboard access, visible focus, semantic labels, sufficient contrast, and usable touch targets.
- Respect reduced-motion preferences and safe-area insets.
- Provide explicit loading, waiting, error, reconnecting, and disabled states; do not leave controls silently inert.
- Mute audio in minimized mode and clean up audio/timers on teardown.

## 9. Testing and release gates

### Domain tests

- Legal and illegal actions.
- Turn/role/phase authorization.
- Win, draw, and terminal edge cases.
- Invalid and malformed payloads.
- Duplicate, stale, out-of-order, and wrong-session messages.
- Snapshot schema and restoration correctness.
- Deterministic replay where applicable.

### Bridge and multiplayer tests

- Listener registered before outbound READY.
- Exact parent origin and parent-window source validation.
- Initial host event ordering and later updates.
- TCP/UDP serialization and recipient validation.
- Host-authenticated sender enforcement.
- OWNER/GUEST/spectator assignments and participant replacement.
- OWNER departure and no implicit promotion.
- Join, reconnect, snapshot recovery, bounded retry, and disposal.
- No stale callback can mutate a replacement session.

### Browser and integration tests

- At least two independent browser contexts for multiplayer.
- Exercise real iframe origin behavior and the host protocol harness.
- Test Chromium, Firefox, and WebKit; desktop and mobile viewports.
- Verify the game remains functional when embedded and standalone preview is explicitly supported.
- Verify board/state parity on both clients after every authoritative action.
- Test display mode and minimized audio behavior where applicable.

### Build and publication

- Run app-specific Nx targets for test, typecheck, lint, and build.
- Verify each app builds independently and writes only to its own `dist`.
- Verify catalog absence does not break the app build.
- Verify the app has an App Store icon PNG at 48 × 48 pixels and the required `index.html` entry point.
- Record third-party code, packages, fonts, images, and sound asset provenance in `docs/licensing/THIRD_PARTY_NOTICES.md`.
- Deploy each app from its own release configuration. Cloudflare Pages for the main Free4Talk site must remain restricted to the `main` branch.
- Submit the External App through the official publishing process only after policy and integration checks pass.

## 10. Chess reference: proven patterns to reuse

The Free4Talk Chess implementation demonstrates useful patterns:

- Canonical chess.js state separated from cm-chessboard rendering.
- OWNER-authoritative moves and clock/result decisions.
- Per-player board orientation based on assigned color.
- Sequence-guarded state snapshots and acknowledgements.
- Explicit sync requests and reconnect restoration.
- Match lifecycle distinct from host initialization.
- Profile iframe usage for participant names and avatars.
- Move history/PGN kept separate from the board projection.

These are examples, not a mandate that every game needs chess clocks, PGN, variants, or the same match protocol. Reuse the principles and only the features relevant to the game.

## 11. Official references

- [Free4Talk App Store repository](https://github.com/daoquangphuong/app-store)
- [Integration Protocol](https://github.com/daoquangphuong/app-store/blob/main/Integration-Protocol.md)
- [Before You Start](https://github.com/daoquangphuong/app-store/blob/main/Before-You-Start.md)
- [Publishing Guide](https://github.com/daoquangphuong/app-store/blob/main/Publish.md)
- [Official Demo](https://github.com/daoquangphuong/app-store/tree/main/src/apps/demo)
- [Free4Talk Chess reference](https://github.com/aurthoo/f4t-chess)
- [Repository multiplayer session contract](../architecture/multiplayer-sessions.md)
- [Free4Talk bridge contract](../integration/free4talk-protocol.md)
- [Adding a game](./adding-a-game.md)
