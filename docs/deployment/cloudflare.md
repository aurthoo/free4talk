# Cloudflare deployment

## Deployment model

- **Cloudflare Pages** hosts each static frontend independently. Every app publishes only its own `apps/<app-id>/dist` directory.
- **Cloudflare Workers** is the target for future server-side APIs, webhooks, matchmaking, durable session coordination, or other runtime services. Do not turn the current static game frontends into Workers just to host their files.
- Shared source packages remain build-time workspace dependencies; one deployed app never serves another app's files.

The current deploy workflow publishes preview deployments from `develop`. Production deployments should be enabled only after the release branch and production promotion policy are agreed; this repository currently protects the rule that implementation commits target `develop`, not `main`.

## Cloudflare Pages projects

Create these two Pages projects in the intended Cloudflare account before enabling the workflow:

| App | Pages project | Build output |
| --- | --- | --- |
| Catalogue | `free4talk-game-collection` | `apps/game-collection/dist` |
| Tic-Tac-Toe | `free4talk-tic-tac-toe` | `apps/tic-tac-toe/dist` |

The GitHub Actions workflow deploys prebuilt artifacts with Wrangler; configure the Pages projects for Direct Upload / Wrangler deployment rather than configuring a second competing build pipeline in the Pages dashboard.

## GitHub Actions configuration

Add these repository Actions secrets:
- `CLOUDFLARE_API_TOKEN`: API token with Cloudflare Pages edit permission for the target account.
- `CLOUDFLARE_ACCOUNT_ID`: Cloudflare account ID.

Optional repository Actions variable:
- `TIC_TAC_TOE_PUBLIC_URL`: canonical HTTPS URL for the deployed Tic-Tac-Toe app, including trailing slash. If omitted, the catalogue build uses `https://free4talk-tic-tac-toe.pages.dev/`.

The workflow is `.github/workflows/cloudflare-pages.yml`. It builds and deploys each app in a separate matrix job on pushes to `develop` when app or shared-package inputs change. It can also be started manually with **Actions → Deploy apps to Cloudflare Pages → Run workflow**.

Each job runs `bun install --frozen-lockfile`, builds only its app with Nx, then deploys only that app's `dist` directory. Build outputs are not shared between jobs.

## Local build and preview

```bash
bun install --frozen-lockfile
bunx nx run game-collection:build
bunx nx run tic-tac-toe:build

bun --cwd apps/game-collection run preview
bun --cwd apps/tic-tac-toe run preview
```

For local catalogue development, copy `apps/game-collection/.env.example` to `.env.local` and set `VITE_TIC_TAC_TOE_APP_URL` to the local game URL. Do not commit real credentials or `.env.local` files.

## Custom domains and SPA behavior

Attach a separate custom domain or subdomain to each Pages project. Keep the app base path at `/` when each app owns its hostname. If an app is intentionally mounted under a path prefix, set `VITE_APP_BASE_PATH` at build time to that root-relative path.

Vite emits a static `index.html` entry. If client-side routes are added later, verify direct navigation and refresh behavior on Pages and add an app-scoped `_redirects` file only when required by that app's router. Do not add broad rewrites that can mask missing static assets.

## Cloudflare Workers services

No Worker service is currently required by the two static apps. When a server-side capability is introduced:
1. Create a separately named Worker under an appropriate `apps/<service-id>` or `services/<service-id>` boundary.
2. Add a dedicated `wrangler.toml` or `wrangler.jsonc`, explicit compatibility date, bindings, environment definitions and Nx targets.
3. Keep secrets in Cloudflare Worker secrets / GitHub Actions secrets; never put them in `VITE_*` variables because those are public build-time values.
4. Deploy the Worker independently from Pages, with separate permissions, environment, tests and rollback path.
5. Use Durable Objects only for stateful coordination that needs single-instance consistency; use D1, R2, Queues or KV only when the service's requirements justify them.

Do not add placeholder Worker bindings or deploy a Worker without an actual runtime entry point and tested service contract.
