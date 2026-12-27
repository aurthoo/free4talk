# Repository instructions for coding agents

- Preserve the package boundaries documented in `docs/architecture/overview.md`.
- Do not let individual games access `window.parent`; use `@free4talk/free4talk-bridge`.
- Do not invent Free4Talk protocol fields. Verify the official Integration-Protocol.md and demo before implementing message serialization.
- Keep game rules pure and deterministic; add Vitest coverage for every state transition.
- Treat all client messages as untrusted and validate multiplayer actions at the authoritative session coordinator.
- Do not import third-party game code, artwork, fonts or audio without a license review and a `THIRD_PARTY_NOTICES.md` entry.
- Keep the App Store shell responsive at narrow mobile widths and usable with touch and keyboard.
- Run `bun run typecheck`, `bun run lint`, `bun run test` and `bun run build` before considering a change complete.
