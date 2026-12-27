# Shared UI system

## Ownership

`packages/ui` is the single shared UI foundation for Free4Talk applications and games.

- Shared, accessible primitives belong in this package.
- Game-specific presentation belongs with the game package.
- Applications consume the public API from `@free4talk/ui`.
- Do not copy shared buttons, cards, badges, separators, or form controls into individual games.

## Component conventions

The package follows shadcn/ui composition conventions: small composable components, explicit variants, semantic HTML, and caller-provided `className` extension points. The existing `Button`, `Panel`, and `StatusBadge` exports remain compatible.

The `Input` and `Textarea` components preserve native form attributes, support explicit invalid state, and expose `aria-invalid` for assistive technology. Associate visible labels and error/help text in consuming forms using `htmlFor` and `aria-describedby`; controls intentionally do not render implicit labels.

The field composition API provides `Field`, `FieldLabel`, `FieldDescription`, and `FieldError`. Keep IDs explicit and connect controls to labels with `htmlFor`; connect help and error copy with `aria-describedby`. `FieldError` is omitted when empty and announces present messages politely through an alert role. The required marker is decorative; native `required` remains the source of form validation semantics.

The `cn()` helper supports conditional class composition without adding a runtime dependency. It intentionally does not yet perform Tailwind utility conflict resolution.

## Styling and responsive behavior

The current shared stylesheet owns the stable design tokens and baseline component styles. Keep touch targets at least 44px, preserve visible keyboard focus, respect reduced-motion preferences, and avoid hover-only interactions.

## Tailwind and shadcn/ui rollout

Tailwind CSS is the target utility styling system. The current commit establishes the shared component API and token boundary first; Tailwind's build plugin and utility generation are a separate dependency change because the repository's frozen Bun lockfile must be regenerated with Bun 1.5.0 rather than hand-edited. Do not introduce CDN-based Tailwind or bypass the frozen lockfile in CI.

When the lockfile can be regenerated, add Tailwind to the workspace toolchain, scan both `apps/**/src` and `packages/**/src`, and layer utility classes over the shared token system. Add Radix primitives only when an accessible interactive component needs them; do not add the entire Radix set pre-emptively.
