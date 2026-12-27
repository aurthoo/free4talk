# Local CI

Run the same required quality checks locally before pushing.

## Requirements

- Bun **1.5.0**, matching GitHub Actions.
- A clean dependency install from the committed lockfile.

Check the installed version:

```sh
bun --version
```

Install exactly the locked dependencies:

```sh
bun install --frozen-lockfile
```

Run the required quality pipeline:

```sh
bun run ci
```

The command runs, in order:

1. TypeScript type checking across Nx projects.
2. ESLint across projects with configured lint targets.
3. Unit tests.
4. Production builds.

The command stops at the first failure and returns a non-zero exit code.

## Responsive browser tests

The GitHub Actions workflow runs a separate Playwright browser job after quality checks. It covers Chromium, Firefox, and WebKit on desktop, plus Pixel 7 and iPhone 13 mobile emulation. The viewport suite checks narrow phone, standard phone, tablet, laptop, and desktop widths for horizontal overflow.

Install the supported browser engines once on a local machine:

```sh
bunx playwright install
```

Run the browser suite:

```sh
bun run e2e
```

## Before pushing

```sh
git status --short
bun --version
bun install --frozen-lockfile
bun run ci
bun run e2e
git push origin develop
```

Do not push when either required command fails. Fix the first reported failure and rerun the full pipeline.

## Environment parity

GitHub Actions runs on Ubuntu. For the closest local reproduction, run these commands in an Ubuntu environment or Linux container with Bun 1.5.0. Local success is a strong pre-push gate, but GitHub Actions remains the final verification because hosted runner images and GitHub-specific behavior can differ.
