# Adding a game

Before implementing a game, follow the [Free4Talk Game Development Standard](./standard.md). It defines the official host contract, architecture boundaries, multiplayer safety and recovery rules, accessibility requirements, and release gates.

A game has two separate layers: reusable game-domain logic in `packages/games/<game-id>` and the actual independently deployable Free4Talk app in `apps/<game-id>`. A game is not considered complete as an App Store entry until the app exists and can build independently.

## 1. Create the domain package (when reusable logic is needed)

1. Create `packages/games/<game-id>`.
2. Add a package manifest with a unique `@free4talk/<game-id>` name.
3. Keep rules/state transitions pure and deterministic.
4. Export typed state, actions, reducers and capability metadata.
5. Test legal/illegal actions, win/draw states, boundary cases and replay behavior.

## 2. Create the deployable app

Create `apps/<game-id>` with its own:

- `package.json` and workspace dependencies;
- `project.json` with `dev`, `build`, `test`, `lint` and `typecheck` targets as applicable;
- `vite.config.ts` (or an app-appropriate build configuration);
- `tsconfig.json`;
- `index.html`, `src/main.tsx` and app-owned UI;
- `public/` assets, icons and app metadata;
- app-specific unit and browser tests.

Create an app-specific `public/icon.svg` and export it as `public/icon.png` for
the favicon. The icon should be recognizable from the app's name or game, not a
copy of another app's generic logo.

The app's Nx build output must be isolated at `apps/<game-id>/dist`. Keep app dependencies explicit in its own manifest. Import shared capabilities through workspace packages; never import source files from `apps/another-app`.

## 3. Build and deploy independently

```bash
bunx nx run <game-id>:dev
bunx nx run <game-id>:test
bunx nx run <game-id>:typecheck
bunx nx run <game-id>:build
```

Configure the hosting provider to publish only `apps/<game-id>/dist`. Give each app its own deployment project, URL, environment variables and release controls. A deployment of one game must not deploy the catalog or another game.

Nx may build shared package dependencies before the app build. That is dependency compilation, not a multi-app deployment.

## 4. Register in the catalog (optional)

Register metadata in `packages/game-registry` if the game should appear in `apps/game-collection`. The catalog must consume metadata or links, not import the game's application source or bundle its runtime. The game must remain independently buildable when the catalog is absent.

## 5. Quality checklist

- Test at 320px, 375px, tablet and desktop widths; test touch and keyboard.
- Verify iframe origin/source checks, focus management and teardown.
- Respect reduced motion, safe areas and accessible touch targets.
- Mute game audio while minimized when applicable.
- Record code and asset provenance in `docs/licensing/THIRD_PARTY_NOTICES.md`.

## Multiplayer checklist

- Use temporary Free4Talk participant IDs only within the current room.
- Validate sender, turn ownership, game phase and action legality.
- Include session ID, message ID and monotonically increasing sequence/revision.
- Make handlers idempotent and handle duplicate messages.
- Handle reconnect, stale snapshots and OWNER departure.
- Never trust client-supplied scores or terminal outcomes without validation.
