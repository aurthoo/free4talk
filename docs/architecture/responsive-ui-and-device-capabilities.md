# Responsive UI and device capabilities

The collection uses shared workspace packages so every game inherits the same interaction and accessibility baseline.

## Shared packages

- `@free4talk/ui`: accessible button, panel, and status primitives plus shared design tokens.
- `@free4talk/device-capabilities`: feature detection for touch/coarse pointer, orientation, reduced motion, standalone display mode, online state, vibration, and optional motion-sensor permission/subscriptions.

## Responsive design rules

- Mobile-first layouts; use fluid grids and CSS `clamp()` rather than device-specific fixed widths.
- Support narrow 320px viewports, portrait and landscape, tablets, laptops, and large desktop screens.
- Respect `env(safe-area-inset-*)` for notched devices and embedded/full-screen layouts.
- Interactive targets are at least 44px high; use `touch-action: manipulation` for game controls.
- Never rely on hover. Hover enhancements are only enabled for fine pointers.
- All controls must work with keyboard, touch, mouse, and assistive technology.
- Honor `prefers-reduced-motion`; do not communicate game state by color alone.
- Avoid remote font or icon dependencies for essential rendering; system fonts keep the app usable offline and inside constrained host webviews.

## Device and sensor policy

Capability detection is not the same as permission. Vibration is only triggered by a direct gameplay interaction. Motion sensors are not started automatically: call `requestMotionPermission()` from an explicit user gesture, explain why the feature is needed, and provide a non-sensor fallback. Once permission is granted, games can use `subscribeToDeviceOrientation()` or `subscribeToDeviceMotion()`; both return cleanup functions and expose local readings only. Stop subscriptions when the game is paused, hidden, or unmounted. Do not collect or transmit sensor readings unless a game has a clear user-facing need and an explicit privacy review.

Orientation is informational only. Games must remain usable in either orientation; do not force screen rotation.

## Browser compatibility

Use progressive enhancement and feature detection rather than user-agent sniffing. Unsupported APIs return a safe fallback. Re-check capabilities on resize, orientation changes, online/offline events, and media-query changes. Playwright runs responsive checks on Chromium, Firefox, and WebKit desktop projects, plus Pixel 7 and iPhone 13 mobile emulation. Physical-device validation is still required before release for touch ergonomics, Safari permission prompts, and embedded Free4Talk webview behavior.

## Game author checklist

1. Use shared `Button` and `Panel` primitives where applicable.
2. Keep game rules independent of DOM, sensors, and host APIs.
3. Keep the playable area fluid and preserve board aspect ratios.
4. Provide visible focus states, accessible names, and live status announcements.
5. Support reduced motion and no-hover input.
6. Test 320px, 375px, 768px, 1024px, and wide desktop viewports in portrait and landscape.


## Room-first game UX (Free4Talk embedded view)

The host room already provides call controls, participant tiles, and room navigation. A game must not recreate those controls or spend scarce mobile height on decorative branding. The embedded game is a focused activity surface.

### Active match hierarchy

For a two-player board game, use this order:

1. Compact opponent/player identity and status strip.
2. The primary game surface, sized to the available width while preserving its aspect ratio.
3. Compact active-player/turn indicator with timer or score only when relevant.
4. One clear secondary action such as **New Game**.

Keep player identity visible without duplicating large avatars or host participant cards. Make the current turn obvious with more than color alone (label, indicator, or icon). Controls should remain reachable without covering the board.

### New-game flow

- Open a compact dialog or bottom sheet rather than navigating away from the room.
- Put the most common choice first (for example, time control).
- Group optional bot difficulty and room-player selection below it.
- Use concise labels and large touch targets; avoid paragraphs and redundant descriptions.
- Show one primary action per selectable opponent.
- Close the sheet after starting the game and return focus to the game surface.

### Responsive behavior

- On narrow portrait screens, hide catalogue descriptions, decorative branding, and secondary capability panels; preserve the board and essential controls.
- On short landscape screens, prioritize the board and active match status. Do not force portrait orientation.
- Use the full available embedded width while respecting safe-area insets.
- Avoid page-level horizontal scrolling at 320px and above.
- Keep the host's own controls outside the game UI. Do not place fixed bottom navigation over the game board.

The collection shell applies a compact room-first treatment at phone widths. Individual games should follow the same hierarchy while retaining their own game-specific controls.
