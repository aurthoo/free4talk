# Contributing

- Keep `main` releasable; do feature work on short-lived branches from `develop`.
- Use conventional commit messages.
- Add unit tests for game rules and integration tests for host transport changes.
- Do not add third-party game code or assets without a recorded licence review.
- Run `bun run typecheck`, `bun run lint`, `bun run test` and `bun run build` before opening a PR.
- Keep game packages isolated and avoid app-shell imports from shared packages.
