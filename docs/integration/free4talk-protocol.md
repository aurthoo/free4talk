# Free4Talk host integration

This package is the only boundary between game code and the Free4Talk iframe host. Games must not access `window.parent` directly.

## Verified host contract

The implementation follows the official [Free4Talk Integration Protocol](https://github.com/daoquangphuong/app-store/blob/main/Integration-Protocol.md) and its [demo client](https://github.com/daoquangphuong/app-store/blob/main/src/apps/demo/assets/free4talk.js).

- Parent origin: `https://www.free4talk.com`.
- Register the message listener before sending `{ cmd: 'READY' }`.
- Initial host messages arrive in this order: `ME`, `PARTICIPANT_LIST`, `DISPLAY_MODE`, then `READY`.
- Host information is carried in `data`: `ME` is `{ id, role }`, `PARTICIPANT_LIST` is an array of `{ id, role }`, and `DISPLAY_MODE` is `NORMAL` or `MINIMIZED`.
- Verified against the production host bundle: `PARTICIPANT_LIST` reports **remote participants only** and never contains the local participant. `ME` is the sole carrier of local identity, and the host-session layer synthesizes the `ME` entry into the published roster. Do not infer membership or readiness from roster self-absence.
- Outgoing application messages use `{ cmd: 'MESSAGE', protocol: 'TCP' | 'UDP', to, data }`. A recipient array is serialized as IDs separated by `|`.
- Incoming application messages use `{ cmd: 'MESSAGE', from, data }`. Trust `from` for sender identity; never trust a sender ID embedded in the application payload.
- TCP is for reliable, ordered game state. UDP is best-effort and only suitable for disposable updates.
- Participant IDs are temporary and room-scoped. OWNER departure does not imply automatic ownership transfer.

## Bridge lifecycle

Call `connect()` once when the embedded app mounts and `disconnect()` on teardown. `isConnected` means the listener is registered; `isInitialized` becomes true only after the host's initial `READY` message. Do not send app messages before initialization.

The bridge validates the parent window and exact origin, handles only documented commands, and exposes opaque `data` for domain-level validation. It deliberately does not interpret game payloads.

## Host session manager

Use `createFree4TalkHostSession(bridge)` as the application-facing lifecycle store. It subscribes before connecting, tracks the latest `ME`, `PARTICIPANT_LIST`, and `DISPLAY_MODE` values, and marks the session ready only after the host sends its inbound `READY`. Participant records are validated against the documented `OWNER` and `GUEST` roles; malformed updates are ignored. Subscribe to immutable snapshots for UI state and call `disconnect()` during teardown. The manager does not infer participant names, promote a new OWNER, or treat voice-room members as app-session participants.

## Sending

Use `sendTcpMessage(to, data)` for moves, answers, starts, and snapshots. Use `sendUdpMessage(to, data)` only for ephemeral high-frequency updates. Both methods return `false` when the bridge is not initialized or recipients are invalid.

## Testing

The bridge Vitest suite covers listener ordering, origin/source validation, host initialization, TCP/UDP serialization, recipient validation, and teardown.
