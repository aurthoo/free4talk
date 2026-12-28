# Multiplayer session contract

## Responsibilities

- `free4talk-bridge` owns the iframe boundary, origin validation, and host message serialization.
- `createFree4TalkTransport` maps validated host `MESSAGE` events into `GameEnvelope` objects and maps reliable/ephemeral sends to TCP/UDP.
- `createAuthoritativeSession` owns the shared state transition policy. Game packages provide their own action and state guards, reducer, and legality validator.

## Wire envelope

Application payloads use protocol version 1:

- `sessionId`: room-scoped game session identifier.
- `messageId`: sender-generated unique message identifier.
- `sequence`: monotonically increasing per-sender sequence.
- `senderId`: local sender identity on outbound messages. On inbound messages it is replaced with the host-authenticated `from` field.
- `type`, `payload`, and `sentAt`: typed application message data, opaque payload, and Unix timestamp in milliseconds.

The adapter rejects malformed envelopes, blank sender IDs, invalid sequence values, and messages without a payload. It never trusts a sender ID embedded in the application payload.

## Authoritative flow

1. The current OWNER starts with a session snapshot and creates the coordinator.
2. A non-owner calls `dispatch(action)`; the coordinator sends `SESSION_ACTION` directly to the current OWNER. The guest does not optimistically mutate shared state.
3. The OWNER checks the action shape, invokes the game-provided legality validator, and applies the pure reducer only when valid.
4. The OWNER increments the snapshot revision and broadcasts `SESSION_SNAPSHOT` using reliable TCP.
5. Clients accept snapshots only when the host-authenticated sender is the current OWNER, the session ID and state schema match, and the revision is newer than their current revision.
6. Duplicate or out-of-order per-sender sequence numbers are discarded.

## Game integration

Provide a runtime type guard for both actions and state. The action validator must enforce game rules (turn ownership, legal moves, phase, and terminal-state constraints); TypeScript types alone are not runtime validation.

The transport recipient provider should return current Free4Talk app-participant IDs, not every voice-room participant. The adapter excludes the local participant and de-duplicates recipients.

## Tic-Tac-Toe integration

The game package exposes a separate `./multiplayer` entry point so room-specific rules stay out of the base board implementation. The OWNER is assigned X and the sole GUEST is assigned O. Each move includes only a cell index; the authenticated Free4Talk `from` identity is used by the OWNER to validate whose turn it is. The game collection creates a room-scoped session only after the host is ready and exactly one OWNER plus one GUEST are present. Until then, the embedded board is read-only and displays a waiting state. Standalone preview continues to use local-only rules. Rematch is available only through explicit synchronized request/accept/decline/cancel actions. The runtime state guard also verifies board counts, turn parity, winner lines, terminal status, and pending-rematch consistency before a replicated snapshot can be accepted.

## Ownership and recovery

The OWNER is the room-level application authority for the life of the session, not a trusted server. Validation prevents ordinary clients from applying unapproved transitions, but a malicious or compromised OWNER client can still forge snapshots. This model is suitable for casual room games, not adversarial or high-stakes play. If the OWNER leaves, the coordinator does not silently elect another participant because the host does not guarantee OWNER transfer. The app must show a waiting/restart state or use a separately designed, explicit recovery protocol. Reconnect recovery uses an explicit `SESSION_SNAPSHOT_REQUEST` from a non-owner. The OWNER validates the request envelope and replies with its current snapshot directly to that participant. Only a participant currently assigned a seat in the game state may request a snapshot; the OWNER rejects a request from any other host-authenticated sender before recording its sequence or responding, and reports the rejection through the `session.message_rejected` diagnostic. The requester accepts the response only from the current host-authenticated OWNER; while a request is outstanding it can replace a stale local revision, allowing an OWNER restart to re-establish the authoritative state. Requests retry up to three times by default with a three-second interval, then leave synchronization pending for an explicit retry. The retry timer is cleared on a valid response or session disposal. Consumers can subscribe to synchronization-state changes; the game UI displays an explicit retry action after automatic recovery attempts are exhausted. The Tic-Tac-Toe hook requests an OWNER snapshot whenever a guest session is created or recreated. It does not reuse a locally cached snapshot across host lifecycle transitions: the current host protocol does not expose a room ID, so the same participant pair can appear in a different room and stale state cannot be distinguished safely. A changed `ME` identity clears the previous participant roster until the new roster arrives, and a game session is created only when the local identity is present in the exact OWNER/GUEST roster. This avoids authorizing a session with a stale roster. State is not durable across a full page reload, and the protocol does not elect a replacement OWNER.


## Tic-Tac-Toe rematch lifecycle

A rematch is a synchronized, consent-based action sequence. Either player may request one after the current round reaches a terminal state. The other player may accept or decline; the requester may cancel while the request is pending. Only an accepted request resets the board and increments the round number. All transitions pass through the same OWNER-authoritative validation and snapshot broadcast path, so a local UI action never resets only one participant's board. A new round preserves the OWNER=X and GUEST=O seat assignments.


## Room departure states

The host-session layer derives a room status from the latest host-authenticated `ME` identity and `PARTICIPANT_LIST` roster. Production Free4Talk hosts deliver `ME` as the only carrier of local identity and report `PARTICIPANT_LIST` as remote participants only, so the host-session layer synthesizes the authoritative `ME` entry into every published roster; a roster that omits the local participant is the normal state, not a rejoin signal. The UI reports rejoining only while the host has not yet delivered a `ME` identity. A guest whose roster no longer contains an OWNER is shown an explicit host-left state; an OWNER without a GUEST is shown as waiting for an opponent. No client automatically assumes OWNER authority when the OWNER leaves. A new OWNER must be assigned by the host and delivered through the normal host identity and roster events before a multiplayer session can be created.


## Room generation handshake

Free4Talk's current embedded-game protocol does not expose a stable room identifier. Tic-Tac-Toe therefore uses an OWNER-generated session generation rather than deriving the game session ID from participant identity alone. The OWNER creates a fresh opaque generation token when its host-session lifecycle initializes. A GUEST sends a direct TCP bootstrap request containing both expected participant IDs and a per-lifecycle request nonce; the OWNER responds with the current generation. The GUEST accepts the response only when it arrives from the host-authenticated OWNER and matches its request nonce and both participant IDs, then requests the authoritative game snapshot using that generation ID. Bootstrap messages use a separate message kind and are rejected by the normal game-envelope parser.

This protects against delayed bootstrap responses from an earlier guest lifecycle and prevents a later OWNER initialization from reusing the same deterministic session ID. It does not create a host-authoritative room identity: if Free4Talk transitions rooms without emitting any observable lifecycle or participant change, the embedded app cannot know that a new room began. A future host-protocol room ID or explicit room-transition event remains the definitive solution.

The multiplayer package also includes an in-memory two-client integration test that exercises the bootstrap request/response over the Free4Talk transport adapter, the GUEST's authoritative snapshot recovery, and a guest action round-trip through OWNER validation and snapshot broadcast. A separate stale-lifecycle assertion verifies that a response carrying an earlier request nonce is ignored.

The integration suite also runs two independent session generations concurrently for the same OWNER/GUEST identities. It verifies that actions and delayed snapshots from one generation do not mutate the other generation's state, covering the repeated-participant room-isolation case that deterministic participant-derived IDs could not distinguish.

## Reconnect race protection

Host-session subscriptions are fenced by a monotonically increasing local lifecycle generation. Disconnect invalidates the active generation before unsubscribing, so a callback already queued by the previous bridge connection cannot overwrite the new participant identity. Multiplayer sessions similarly mark themselves disposed before transport cleanup; already-queued transport callbacks, new dispatches, and snapshot requests are ignored after disposal. These guards protect local lifecycle boundaries. They do not substitute for a host-provided room ID or event generation token, which would be required to correlate host events across otherwise indistinguishable room transitions.

## Participant replacement and role transitions

The bridge clears its cached participant roster whenever the host-authenticated local participant ID or role changes. Game-session creation additionally uses `getFree4TalkGameAssignment`, which requires a connected and READY host, exactly two roster entries, one distinct OWNER and one GUEST, and an exact match between the local ME identity/role and its roster entry. A roster replacement invalidates the React session effect through its participant key; a role change invalidates the previous assignment even when the participant ID stays the same. The effect cleanup unsubscribes bootstrap/session listeners and disposes the old multiplayer session. The next session is created only after the replacement roster is consistent.

This is client-side lifecycle validation against the host-authenticated participant list. The host remains the source of identity/role truth; embedded game messages cannot change the assignment. Automated bridge tests cover participant replacement, same-ID role changes, stale local roles, incomplete rosters, and extra participants.

The Tic-Tac-Toe React hook also tags each mounted session view with the exact host/roster assignment key. During render, it hides any view whose key no longer matches the current validated assignment, before the replacement effect cleanup/setup runs. This closes the stale-render window in which an old board could otherwise remain briefly interactive while React processes a participant or role change.

## OWNER departure during an active game

When the host roster removes the OWNER while the local GUEST remains present, the validated game assignment becomes null immediately. The Tic-Tac-Toe hook hides the previous session view, its effect disposes the old transport/session subscriptions, and the app disables board actions while displaying the existing `owner-left` recovery state. No client-side OWNER election is attempted: a replacement OWNER must be assigned by Free4Talk, after which a fresh, validated assignment and room-generation bootstrap establish the next session. A bridge regression test verifies both assignment invalidation and the `owner-left` status for an in-progress room.

## Structured multiplayer diagnostics

The multiplayer package exports a bounded in-memory diagnostic reporter and stable event codes for transport rejection/send failures, invalid or rejected session messages/actions/snapshots, snapshot recovery attempts/timeouts, session disposal, invalid room assignments, bootstrap retries/timeouts, and OWNER departure. The reporter retains at most 50 recent events by default and supports subscriptions, clearing, and disposal.

Diagnostic details are allowlisted scalar metadata only. Arbitrary payloads, message bodies, participant IDs, and room/session identifiers are never copied into diagnostic events. The game hook connects transport/session events to the reporter and exposes the event stream to the UI. The diagnostics disclosure panel shows recent event codes and local timestamps, and can be cleared by the user. This is an in-memory troubleshooting aid, not remote telemetry or a durable audit log; events are lost when the app session ends.
