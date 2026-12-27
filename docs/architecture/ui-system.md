# Shared UI system

## Ownership

`packages/ui` is the single shared UI foundation for Free4Talk applications and games.

- Shared, accessible primitives belong in this package.
- Game-specific presentation belongs with the game package.
- Applications consume the public API from `@free4talk/ui`.
- Do not copy shared buttons, cards, badges, separators, or form controls into individual games.

## Component conventions

The package follows shadcn/ui composition conventions: small composable components, explicit variants, semantic HTML, and caller-provided `className` extension points. Existing `Button`, `Panel`, and `StatusBadge` exports remain compatible.

`Input`, `Textarea`, and `Select` preserve native form attributes and expose invalid state through `aria-invalid`. `Checkbox` and `Radio` are native input controls. `RadioGroup` is a semantic fieldset wrapper; supply a legend and give each radio a shared `name` to retain native grouping, keyboard behavior, and form submission. Associate visible labels and help/error text using `htmlFor` and `aria-describedby`.

The shared `DropdownMenu` provides a compact action list with menu-button semantics. Supply a trigger `label` and an array of labeled actions; each action receives an `onSelect` callback and may be disabled or marked destructive. It supports Arrow Up/Down, Home/End, Escape, Tab dismissal, first-character typeahead, outside-pointer dismissal, and focus restoration after activation or Escape. Keep actions concise and avoid using this for complex navigation trees or nested menus. The shared `Tooltip` associates short, non-interactive explanatory text with its trigger using `aria-describedby` and `role=tooltip`. It is revealed on pointer hover and keyboard focus; it is supplemental only and must not contain interactive controls or essential instructions. Do not rely on hover for touch users—put essential information in the visible interface. The shared `Dialog` is a controlled native `<dialog>` wrapper. Provide a stable title and `onOpenChange`; optionally provide a description. It uses `showModal()` so browsers manage modal focus containment, Escape cancellation, and focus restoration. Keep the open state in the consuming application and render close/cancel actions inside the dialog content. The component does not close on backdrop clicks, avoiding accidental dismissal on touch devices. The field composition API provides `Field`, `FieldLabel`, `FieldDescription`, and `FieldError`. Keep IDs explicit and connect controls to labels with `htmlFor`; connect help and error copy with `aria-describedby`. `FieldError` is omitted when empty and announces present messages politely through an alert role. The required marker is decorative; native `required` remains the source of form validation semantics.

The `cn()` helper supports conditional class composition without adding a runtime dependency. It intentionally does not yet perform Tailwind utility conflict resolution.

## Styling and responsive behavior

The shared stylesheet owns stable design tokens and baseline component styles. Keep touch targets at least 44px for interactive surfaces, preserve visible keyboard focus, respect reduced-motion preferences, and avoid hover-only interactions. Native checkbox and radio inputs retain platform keyboard and assistive-technology behavior.

## Tailwind and shadcn/ui rollout

Tailwind CSS is the target utility styling system. The current commit establishes the shared component API and token boundary first; Tailwind's build plugin and utility generation are a separate dependency change because the frozen Bun lockfile must be regenerated with Bun 1.5.0 rather than hand-edited. Do not introduce CDN-based Tailwind or bypass the frozen lockfile in CI.

When the lockfile can be regenerated, add Tailwind to the workspace toolchain, scan both `apps/**/src` and `packages/**/src`, and layer utility classes over the shared token system. Add Radix primitives only when an accessible interactive component needs them; do not add the entire Radix set pre-emptively.


The shared `Alert` is a composable status-message surface. Use `AlertTitle` and `AlertDescription` for structured content; variants are `default`, `info`, `success`, `warning`, and `destructive`. Non-destructive variants default to `role="status"`; destructive messages default to `role="alert"` for assertive announcement. Override `role` when the urgency differs, and avoid repeatedly mounting or updating alerts for rapidly changing non-critical state.


The compound `Tabs` API consists of `Tabs`, `TabsList`, `TabsTrigger`, and `TabsContent`. Provide a stable `defaultValue` for uncontrolled usage, or pass `value` and `onValueChange` for controlled usage. Triggers and panels are connected with generated IDs and ARIA relationships. Arrow keys move between enabled tabs and activate them; Home/End move to the first/last enabled tab. Horizontal tabs use Left/Right, while vertical tabs use Up/Down. Keep tab labels concise and panel content focused. Inactive panels remain mounted but are hidden.


`Switch` is a native checkbox exposed with `role="switch"` semantics. Use `checked`/`defaultChecked` and `onCheckedChange` for boolean state, or retain the native `onChange` event when integrating with form libraries. An optional visible `label` is associated with the input; optional `description` is connected through `aria-describedby`. Keep the switch label concise and use the control for immediate binary settings rather than form submission choices. The focus ring remains visible for keyboard users, and the touch target meets the shared 44px minimum.


The shared toast system is exposed through `ToastProvider` and `useToast`. Wrap an application or game root once with the provider, then call `const { toast, dismiss } = useToast()` from descendants. A notification accepts a required `title`, optional `description`, one of `default`, `success`, `error`, `warning`, or `info`, and an optional duration in milliseconds (default 5000; `0` disables automatic dismissal). `toast(input)` returns an ID; pass it to `dismiss(id)`, or call `dismiss()` to clear all notifications. The provider keeps a bounded queue (five by default), supports top/bottom and centered/right placement, pauses its dismissal timer while a toast is hovered or focused, and cleans up timers on dismissal/unmount. Error notifications use `role="alert"`; other variants use `role="status"`. Keep messages brief, avoid using toasts for critical information that must remain visible, and do not duplicate the Free4Talk host's own connection or participant UI.

Example:

```tsx
import { ToastProvider, useToast } from '@free4talk/ui';

function SaveButton() {
  const { toast } = useToast();

  return (
    <button
      onClick={() => toast({
        title: 'Settings saved',
        description: 'Your preferences have been updated.',
        variant: 'success',
      })}
    >
      Save
    </button>
  );
}

export function GameRoot() {
  return (
    <ToastProvider>
      <SaveButton />
    </ToastProvider>
  );
}
```


The shared `Avatar` renders a circular image with an initials fallback. Provide a meaningful `alt` label for participant identity; the internal image is decorative because the wrapper exposes that label as its accessible name. If `src` is missing or fails to load, the component displays explicit `fallback` content or derives initials from the first and last words of `alt`. Changing the image source allows a new image to load after an earlier failure. Sizes are `small`, `medium`, `large`, and `xlarge`; use the component for identity decoration, not as a substitute for the host's participant tiles or controls.


The shared `Progress` component supports determinate and indeterminate work. Supply `value` and optional `max` for determinate progress; values are clamped to the valid range. Omit `value` for indeterminate progress. Set an informative `label` or `aria-label` so assistive technology can identify the operation, and pass `aria-valuetext` when a textual description is more useful than the numeric value. Sizes are `small`, `medium`, and `large`. Do not use an indeterminate indicator when a meaningful percentage is available, and avoid presenting a fabricated percentage.


## Loading placeholders

Use `Skeleton` to represent the shape of content while it is loading. It is decorative (`aria-hidden`) and must be paired with a meaningful loading label or status elsewhere when the wait needs to be announced. Variants are `text`, `circular`, and `rectangular`; use `width` and `height` for dimensions. The component respects reduced-motion preferences.

## Accordion

Compose `Accordion`, `AccordionItem`, `AccordionTrigger`, and `AccordionContent`. The default is a single-open, collapsible accordion; set `type="multiple"` to allow several expanded items. Use `value` and `onValueChange` for controlled state or `defaultValue` for uncontrolled state. Each item requires a stable unique `value`; an optional `disabled` item prevents toggling. Triggers are native buttons with `aria-expanded` and `aria-controls`, and panels expose a labeled region. Keep the trigger label descriptive and avoid placing interactive controls inside a trigger.

## Popover

Compose `Popover`, `PopoverTrigger`, and `PopoverContent`. The root supports controlled `open`/ `onOpenChange` or `defaultOpen`. Content is conditionally mounted, positioned relative to the root, and supports `start`, `center`, or `end` alignment. It closes on outside pointer interaction or Escape; Escape restores focus to the trigger. Use for compact supplemental content, not modal workflows or long navigation. The content is a non-modal dialog and should include a clear heading and accessible controls where appropriate.
