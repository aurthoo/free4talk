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

The game package exposes a separate `./multiplayer` entry point so room-specific rules stay out of the base board implementation. The OWNER is assigned X and the sole GUEST is assigned O. Each move includes only a cell index; the authenticated Free4Talk `from` identity is used by the OWNER to validate whose turn it is. The game collection creates a room-scoped session only after the host is ready and exactly one OWNER plus one GUEST are present. Until then, the embedded board is read-only and displays a waiting state. Standalone preview continues to use local-only rules. Multiplayer reset/rematch and automatic recovery are intentionally not enabled until they have explicit synchronized actions.

## Ownership and recovery

The OWNER is the room-level application authority for the life of the session, not a trusted server. Validation prevents ordinary clients from applying unapproved transitions, but a malicious or compromised OWNER client can still forge snapshots. This model is suitable for casual room games, not adversarial or high-stakes play. If the OWNER leaves, the coordinator does not silently elect another participant because the host does not guarantee OWNER transfer. The app must show a waiting/restart state or use a separately designed, explicit recovery protocol. Reconnection and snapshot request/response are follow-up work; this coordinator currently accepts newer OWNER snapshots but does not persist or recover state independently.
