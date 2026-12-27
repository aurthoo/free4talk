# Architecture overview

## Monorepo boundaries

- `apps/game-collection`: deployable Free4Talk App Store frontend.
- `packages/game-sdk`: shared renderer-neutral types and contracts.
- `packages/free4talk-bridge`: iframe host boundary and lifecycle.
- `packages/multiplayer`: transport-neutral session contracts, validated host transport adapter, and OWNER-authoritative session coordinator.
- `packages/game-registry`: catalogue metadata.
- `packages/ui`: shared, composable UI primitives and design tokens for all apps and games.
- `packages/games/*`: independently testable game rules and game-specific code.

## Dependency direction

Games may depend on `game-sdk` and narrowly scoped shared packages. They must not depend on the app shell or access `window.parent` directly. The app shell composes game UI, registry and host integration. Shared visual primitives are imported from `@free4talk/ui`; game-specific UI remains inside its game package.

## Rendering

Use React/DOM for forms, board games, word games and menus. Add Phaser only to games that benefit from canvas rendering. Keep engine-specific code inside that game's package or a dedicated adapter package.

## State ownership

Single-player games own local state. Multiplayer games should use an authoritative session coordinator (initially the Free4Talk OWNER) and validate actions before broadcasting state changes. The browser client is untrusted; never accept a move solely because a client claims it is legal. Non-owners submit typed actions to the current OWNER; the OWNER validates and reduces them, then broadcasts revisioned snapshots. Clients accept snapshots only from the current OWNER and only when the revision advances. OWNER departure does not trigger automatic ownership transfer.
