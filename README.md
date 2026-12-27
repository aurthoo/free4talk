# Free4Talk Games

A TypeScript monorepo for a collection of mobile-friendly single-player and multiplayer games designed for the Free4Talk App Store.

> **Scaffold status:** initial architecture and a working Tic-Tac-Toe rules package. The Free4Talk bridge is deliberately conservative: verify the exact message envelope against the current official `Integration-Protocol.md` before enabling multiplayer transport.

## Stack

- **Bun** workspaces for package management and scripts
- **Nx** for project graph, task orchestration and caching
- **TypeScript** with strict compiler settings
- **React + Vite** for the collection shell
- **Vitest** for unit tests
- **Playwright** for browser-level tests
- **Zod** for runtime validation at trust boundaries

Phaser is intentionally an optional per-game dependency. Not every game needs a canvas engine; simple board, word and party games should stay lightweight.

## Requirements

- Bun 1.2+
- Node.js 22+ (for tools that expect Node)
- Git

## Getting started

```bash
bun install
bun run dev
```

Open the Vite URL printed by the dev server.

## Common commands

```bash
bun run dev                 # Run the collection shell
bun run build               # Build all projects known to Nx
bun run test                 # Run unit tests
bun run lint                 # Lint all projects
bun run typecheck            # Type-check all projects
bun run e2e                  # Run Playwright tests
bun run graph                # Open the Nx project graph
```

## Workspace layout

```text
apps/
  game-collection/           # One Free4Talk App Store entry / game launcher
packages/
  game-sdk/                  # Renderer-neutral game contracts
  free4talk-bridge/          # Host iframe lifecycle and protocol boundary
  multiplayer/               # Transport-independent session primitives
  game-registry/             # Typed catalogue metadata
  games/
    tic-tac-toe/              # First example game: pure rules + tests
docs/
  architecture/
  integration/
  game-development/
  licensing/
```

## Architecture principles

1. **One host integration, many games.** Games depend on `@free4talk/game-sdk`, not directly on `window.parent`.
2. **Keep game rules pure.** State transitions should be deterministic and independently testable.
3. **Transport is an adapter.** Games consume a typed game-session interface; the host bridge owns Free4Talk `postMessage` details.
4. **Single-player is a first-class mode.** Multiplayer is an optional capability, not a required dependency.
5. **Mobile-first.** Touch targets, viewport sizing, reduced motion and audio lifecycle are part of the game contract.
6. **No backend by default.** Use the Free4Talk host message channel for supported room communication. Add a backend only when a game genuinely requires one and policy permits it.
7. **Licence every imported asset.** Track source, author, code licence and asset licence separately.

## Free4Talk integration

The official App Store protocol runs apps in an iframe and uses `window.postMessage`. The bridge must:

- accept messages only from `window.parent` and the exact origin `https://www.free4talk.com`;
- register its listener before sending `{ cmd: "READY" }`;
- handle `ME`, `PARTICIPANT_LIST`, `DISPLAY_MODE` and `MESSAGE`;
- use TCP for reliable state changes and UDP only for disposable, high-frequency updates;
- mute game audio while minimized;
- handle OWNER departure without assuming automatic role transfer.

See [Free4Talk integration notes](docs/integration/free4talk-protocol.md). The bridge currently exposes a safe host-event boundary; wire message sending only after confirming the current protocol envelope from the official documentation.

## Adding a game

1. Create `packages/games/<game-id>`.
2. Add a package manifest and Nx project configuration.
3. Implement pure state and action types using `@free4talk/game-sdk`.
4. Add unit tests for valid moves, invalid moves, terminal states and edge cases.
5. Add the game's UI to `apps/game-collection`.
6. Register metadata in `packages/game-registry`.
7. Add mobile, iframe, keyboard and accessibility checks.
8. Record code and asset licences in `docs/licensing/THIRD_PARTY_NOTICES.md`.

See [Game development guide](docs/game-development/adding-a-game.md).

## Deployment

The collection shell builds to `apps/game-collection/dist`. Configure the hosting provider to publish that directory. The Free4Talk App Store entry should point to the deployed HTTPS URL. The app root must include `index.html` and a 48×48 PNG `icon.png`, as required by the App Store submission guide.

## Licence

The original scaffold is MIT-licensed. Imported games, libraries, fonts, sounds and images retain their own licences. See [THIRD_PARTY_NOTICES.md](docs/licensing/THIRD_PARTY_NOTICES.md).
