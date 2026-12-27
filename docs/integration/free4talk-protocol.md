# Free4Talk host integration notes

The host runs the app in an iframe and communicates using `window.postMessage`.

## Security and lifecycle

- Accept host messages only when `event.source === window.parent`.
- Require `event.origin === 'https://www.free4talk.com'`.
- Register the message listener before sending `{ cmd: 'READY' }`.
- Handle `ME`, `PARTICIPANT_LIST`, `DISPLAY_MODE` and `MESSAGE`.
- `DISPLAY_MODE` can be `NORMAL` or `MINIMIZED`; mute all game audio while minimized.
- The participant list contains app participants that have sent READY, not necessarily every voice-room participant.
- Participant IDs are temporary and room-scoped; they are not permanent account identities.
- The OWNER coordinates shared state. The host does not automatically transfer OWNER if that participant leaves.

## Transport guidance

Use reliable TCP messages for game starts, turns, moves, answers and state snapshots. Use UDP only for disposable high-frequency updates such as transient positions. Keep payloads small (roughly 16 KB chunks are a practical boundary in the host guidance).

## Important implementation gate

This scaffold intentionally does not invent the exact `MESSAGE` send envelope. Before implementing `sendReliable` / `sendEphemeral`, compare the current official `Integration-Protocol.md` and its demo app with the bridge adapter. Add protocol fixtures and integration tests from that source. Keep protocol-specific serialization in `free4talk-bridge`; game packages should see only typed game actions.

## Privacy and policy

Do not add login/registration, collect personal information, fingerprint users or track users across rooms. A random local device identifier may be used for local app preferences, but it is not a verified identity. Respect the App Store no-ads/no-paid-features requirements.
