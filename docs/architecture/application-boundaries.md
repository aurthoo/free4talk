# Application boundaries and independent deployment

## Decision

Every Free4Talk game or app that is published or deployed is an independent Nx application located directly under `apps/<app-id>`. The repository is a monorepo for shared source and tooling, not a single deployable frontend.

A game-domain package is not an application. Keep reusable game rules and state transitions in `packages/games/<game-id>`; keep the playable UI, host integration entry point, static assets and deployment configuration in `apps/<game-id>`.

## Required app boundary

Each deployable app owns:

- a unique Nx project name matching its app ID;
- `package.json` with explicit runtime and workspace dependencies;
- `project.json` with app-scoped dev, build, test, lint and typecheck targets;
- its own build-tool configuration and TypeScript configuration;
- HTML and application entry points;
- public assets, icons, app metadata and app-specific styles;
- app-specific tests and environment-variable documentation;
- an isolated build output at `apps/<app-id>/dist`.

Vite is the current default for React apps, but the boundary is build-tool agnostic. A native, server-rendered or other app may use its appropriate independent build configuration.

## Dependency rules

Allowed:

```text
apps/<app-id> -> packages/*
packages/games/<game-id> -> packages/game-sdk
packages/multiplayer -> packages/game-sdk
```

Not allowed:

- one app importing another app's source code;
- one app relying on another app's `dist` output;
- a game requiring the catalog app to start or build;
- app-specific UI or deployment configuration hidden inside a shared package.

Shared UI, host bridge, multiplayer primitives, device capabilities and SDK contracts belong in shared packages. Keep app-specific composition and routing inside the app.

## Nx build and deployment contract

- `nx run <app-id>:build` builds only the selected app and its declared build dependencies.
- The app's `outputs` target points to `{projectRoot}/dist`.
- `nx run-many -t build` is the explicit all-apps build command.
- Hosting configuration publishes only the selected app's `apps/<app-id>/dist` directory.
- CI should support affected project checks and an independent build check for each deployable app.
- Deployment workflows must be scoped by app path and publish only that app's artifact.
- Shared package changes can trigger builds/tests for dependent apps, but must not cause unrelated apps to be published.

## Catalog app

`apps/game-collection` may remain as an optional discovery/catalog experience. It can display game metadata and link to each game's independently deployed URL. It must not be the runtime container that bundles all games, and individual games must not depend on it.

## Current extraction status

- [x] `apps/tic-tac-toe` exists as an independent Vite/Nx application with its own package, project targets, HTML entry point, TypeScript configuration, styles, host-session hooks and app-level test.
- [x] Convert `apps/game-collection` into a metadata-and-links-only catalogue; it no longer imports game runtime, multiplayer, or host-session code.
- [x] Add app-scoped Cloudflare Pages deployment workflow for the catalogue and Tic-Tac-Toe app; deployment prerequisites and future Workers policy are documented in `docs/deployment/cloudflare.md`.

The Bun workspace lockfile has been regenerated with Bun 1.5.0 to include the new app workspace; CI continues to use frozen-lockfile installation.\n\nThe catalogue validates configured destinations at build time: public game links must use HTTPS, localhost HTTP is allowed for development, and credentials, query strings, and fragments are rejected. Set `VITE_TIC_TAC_TOE_APP_URL` in the catalogue app environment; see `apps/game-collection/.env.example`.\n\nLegacy multiplayer and host-session hooks were removed from the catalogue app after the extraction; their implementation lives with the standalone game.\n\nThe standalone game currently builds to `apps/tic-tac-toe/dist`. Root convenience commands are `bun run dev:tic-tac-toe` and `bun run build:tic-tac-toe`; the canonical Nx targets remain `nx run tic-tac-toe:dev` and `nx run tic-tac-toe:build`.

## Migration policy

The existing `apps/game-collection` currently owns the playable game experience. Migrate each game into its own app in small, verifiable steps:

1. Create the app directory and its independent project/build configuration.
2. Move or extract game-specific UI and app entry points while keeping reusable rules in `packages/games/<game-id>`.
3. Replace catalog runtime imports with metadata and deployed links.
4. Add per-app build/test/typecheck targets and deployment documentation.
5. Verify the app build and responsive/browser tests before removing the old catalog-owned runtime.
6. Keep the old path operational until the new app is verified; do not break the existing Free4Talk entry during migration.

Do not introduce a single shared deployable shell as a hidden dependency of every game.
