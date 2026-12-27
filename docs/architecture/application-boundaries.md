# Application boundaries and independent deployment

## Decision

Every Free4Talk game or app that is published or deployed is an independent Nx application located directly under `apps/<app-id>`. The repository is a monorepo for shared source and tooling, not a single deployable frontend or central game catalogue.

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
- a game requiring a shared catalogue or shell app to start or build;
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

## Current implementation status

- [x] `apps/tic-tac-toe` exists as an independent Vite/Nx application with its own package, project targets, HTML entry point, TypeScript configuration, styles, host-session hooks and app-level tests.
- [x] The game builds to `apps/tic-tac-toe/dist` and has its own Cloudflare Pages project.
- [x] No catalogue/collection app is required by the workspace, app build, test or deployment lifecycle.

## Migration policy

When adding a game:

1. Create `packages/games/<game-id>` for reusable rules and domain logic when needed.
2. Create `apps/<game-id>` with its independent project/build configuration.
3. Keep shared capabilities in `packages/*` and app-specific UI inside its app.
4. Add per-app build/test/typecheck targets and deployment documentation.
5. Verify the app build and responsive/browser tests before publishing it.
6. Deploy only that app's output directory; do not introduce a shared deployable shell as a hidden dependency.
