# Adding a game

1. Create a workspace under `packages/games/<id>`.
2. Add a package manifest with a unique `@free4talk/<id>` name.
3. Keep rules/state transitions pure and deterministic.
4. Export metadata and capability flags (solo, multiplayer, touch, offline).
5. Test legal/illegal actions, win/draw states, boundary cases and replay behavior.
6. Implement UI in the collection app or a game-specific UI entry.
7. Register the game in `packages/game-registry`.
8. Test at 320px, 375px, tablet and desktop widths; test touch and keyboard.
9. Verify iframe behavior, focus, audio mute on minimize and teardown on unmount.
10. Record code and asset provenance in `THIRD_PARTY_NOTICES.md`.

## Multiplayer checklist

- Use temporary Free4Talk participant IDs only within the current room.
- Validate sender, turn ownership, game phase and action legality.
- Include session ID, message ID and monotonically increasing sequence/revision.
- Make handlers idempotent and handle duplicate messages.
- Handle reconnect, stale snapshots and OWNER departure.
- Never trust client-supplied scores or terminal outcomes without validation.
