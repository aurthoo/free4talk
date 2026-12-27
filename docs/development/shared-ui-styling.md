# Shared UI styling

The shared UI package uses Tailwind CSS v4 with the Vite plugin enabled in each independently built app.

## Styling entrypoint

Each app imports `@free4talk/ui/styles.css` before its app-specific stylesheet. The shared stylesheet:

- Imports Tailwind CSS v4.
- Scans app source under `apps/` and shared primitives under `packages/ui/src/`.
- Exposes the Free4Talk CSS variables as Tailwind theme tokens through `@theme inline`.
- Retains the existing `f4t-*` component classes while utilities are adopted incrementally.

Use semantic theme utilities such as `bg-background`, `text-foreground`, `border-border`, and `bg-surface` rather than duplicating palette values.

## Class composition

Import `cn` from `@free4talk/ui` when a component needs conditional or overridable classes:

```tsx
import { cn } from '@free4talk/ui';

<div className={cn('flex items-center gap-2', active && 'bg-surface', className)} />
```

The helper combines conditional values with `clsx` and resolves conflicting Tailwind utilities with `tailwind-merge`. Keep shared primitives in `packages/ui`; app-specific compositions belong in their owning app.

## Verification

The CI pipeline runs unit/type checks and production builds. Playwright also checks that a Tailwind utility is emitted and applied by the standalone Tic-Tac-Toe app. Each app remains independently buildable and deployable to its own Cloudflare Pages project.
