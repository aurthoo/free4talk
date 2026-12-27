# Game Collection

The catalogue is a standalone React/Vite application. It lists games from the shared registry and links to their independent deployments; it does not embed or execute game runtimes.

## Build

From the monorepo root:

```bash
bun install --frozen-lockfile
bunx nx run game-collection:build
```

The static output is written to `apps/game-collection/dist`.

## Cloudflare Pages

- Pages project: `free4talk-game-collection`
- Build output: `apps/game-collection/dist`
- Preview branch: `develop`
- Build base path: `/`

The repository workflow builds this app independently and deploys its output with Wrangler. Required GitHub Actions secrets are documented in [the Cloudflare deployment guide](../../docs/deployment/cloudflare.md).

Set the repository variable `TIC_TAC_TOE_PUBLIC_URL` to the canonical public URL of the independently deployed Tic-Tac-Toe app. If it is unset, the workflow uses the default `https://free4talk-tic-tac-toe.pages.dev/` URL.

Do not put credentials or private values in `VITE_*` variables; Vite embeds them in public client assets.
