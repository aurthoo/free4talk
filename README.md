# Free4Talk

A TypeScript monorepo for independently deployable games and apps designed for the Free4Talk App Store.

> **Architecture:** every game/app is a first-class application under `apps/<app-id>`. Each has its own entry point, build target, output directory and deployment lifecycle. Shared capabilities live in `packages/*`.

## Stack

- **Bun** workspaces for package management and scripts
- **Nx** for project graph, task orchestration and caching
- **TypeScript** with strict compiler settings
- **React + Vite** for app frontends
- **Vitest** for unit tests
- **Playwright** for browser-level tests
- **Zod** for runtime validation at trust boundaries

Phaser is an optional per-app dependency. Keep simple board, word and party games lightweight.

## Requirements

- Bun 1.5.0
- Node.js 22+
- Git

## Getting started

```bash
bun install
bun run dev
```

## Workspace commands

```bash
bun run dev                         # Default local app (currently game-collection)
bun run build                       # Build all Nx projects with build targets
bun run test                        # Test all Nx projects
bun run lint                        # Lint all Nx projects
bun run typecheck                   # Type-check all Nx projects
bunx nx run tic-tac-toe:dev         # Run one app
bunx nx run tic-tac-toe:build       # Build one app and its build dependencies
bunx nx run tic-tac-toe:test        # Test one app
bunx nx run tic-tac-toe:typecheck   # Type-check one app
bunx nx graph                       # Inspect project dependencies
```

## Workspace layout

```text
apps/
  game-collection/                  # Optional discovery/catalog app; not a game runtime dependency
  tic-tac-toe/                      # Independently buildable/deployable game
  chess/                            # Independently buildable/deployable game
packages/
  ui/                               # Shared Tailwind + shadcn/ui-compatible design system
  game-sdk/                         # Renderer-neutral game contracts
  free4talk-bridge/                 # Host iframe lifecycle and protocol boundary
  multiplayer/                      # Transport-independent session primitives
  game-registry/                    # Typed catalogue metadata
  games/
    tic-tac-toe/                     # Reusable rules/domain logic; not the deployable app
docs/
  architecture/
  integration/
  game-development/
  licensing/
```

Only apps that actually exist in the repository should be treated as implemented; the tree above illustrates the intended layout.

## Application boundaries

1. Every deployable game or app lives in its own `apps/<app-id>` directory.
2. Every app owns its `package.json`, Nx `project.json`, Vite/build config, TypeScript config, entry point, static assets and app-specific tests.
3. Every app builds to its own `apps/<app-id>/dist` output. Deploy that directory independently.
4. Apps may depend on shared workspace packages, but must not import another app's source code.
5. Game rules and reusable game-domain logic belong in `packages/games/<game-id>`; the playable UI and Free4Talk entry point belong in `apps/<game-id>`.
6. The collection/catalog app is optional and must not be required to build, run or deploy an individual game.
7. Nx build dependencies may build shared packages, but deploying one app must not publish other apps.
8. App-specific environment variables, host configuration, metadata and deployment workflows remain scoped to that app.

See [Application boundaries and independent deployment](docs/architecture/application-boundaries.md) and the [game development guide](docs/game-development/adding-a-game.md).

## Architecture principles

1. **One host integration, many independent apps.** Apps depend on `@free4talk/game-sdk`, not directly on `window.parent`.
2. **Keep game rules pure.** State transitions should be deterministic and independently testable.
3. **Transport is an adapter.** Games consume a typed game-session interface; the host bridge owns Free4Talk `postMessage` details.
4. **Single-player is first-class.** Multiplayer is an optional capability.
5. **Mobile-first.** Touch targets, viewport sizing, reduced motion and audio lifecycle are part of the app contract.
6. **No backend by default.** Use the Free4Talk host message channel for supported room communication.
7. **Licence every imported asset.** Track source, author, code licence and asset licence separately.

## Free4Talk integration

The official App Store protocol runs apps in an iframe and uses `window.postMessage`. The shared bridge must validate origin and source, register its listener before sending `READY`, handle supported host events, and clean up listeners on teardown. See [Free4Talk integration notes](docs/integration/free4talk-protocol.md).

## Adding a game

1. Create `packages/games/<game-id>` for reusable rules/domain logic when needed.
2. Create `apps/<game-id>` as the independently deployable application.
3. Give the app its own manifest, Nx project targets, Vite config, TypeScript config, entry point, assets and tests.
4. Depend on shared packages through workspace dependencies; never import another app's source.
5. Add tests for game rules, app behavior, responsive layout and host integration.
6. Register catalogue metadata in `packages/game-registry` if the collection app is used.
7. Record code and asset licences in `docs/licensing/THIRD_PARTY_NOTICES.md`.

See [Game development guide](docs/game-development/adding-a-game.md).

## Deployment

Build an app with `bunx nx run <app-id>:build`. Nx builds the app's required workspace dependencies, and the app's output is isolated at `apps/<app-id>/dist`. Current static frontends deploy independently to Cloudflare Pages; future server-side APIs and stateful services may deploy independently to Cloudflare Workers. Deploying one app must not publish or depend on the collection app or any other game.

See [Cloudflare deployment](docs/deployment/cloudflare.md) for Pages projects, GitHub Actions secrets, build configuration and the Worker service policy. The Free4Talk App Store entry for each game should point to that game's deployed HTTPS URL. Follow the official submission requirements for its root document and icon assets.

## Licence

The original scaffold is MIT-licensed. Imported games, libraries, fonts, sounds and images retain their own licences. See [THIRD_PARTY_NOTICES.md](docs/licensing/THIRD_PARTY_NOTICES.md).
