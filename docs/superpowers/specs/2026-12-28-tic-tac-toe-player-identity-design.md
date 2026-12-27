# Tic-Tac-Toe player identity and compact board

## Intent

Make the Free4Talk Tic-Tac-Toe screen feel less dominated by large empty squares and make it clear who is playing each mark by showing real participant names and avatars.

## Goals

- Reduce the board's maximum width to about 320px while retaining responsive sizing for narrow and short viewports.
- Show two compact player cards above the board, with each player's Free4Talk avatar, name, mark, and current-turn state.
- Obtain names and avatars using the documented Free4Talk profile iframe, addressed by IDs from the verified app-session roster.

## Non-goals and anti-goals

- Do not alter game rules, multiplayer messages, or the Free4Talk bridge protocol.
- Do not infer names or image URLs from participant IDs, scrape the parent room UI, or read `window.parent`.
- Do not remove the existing standalone mode or its current turn/status behavior.

## Constraints

- The bridge exposes validated participant IDs and roles; the official Integration Protocol separately documents `external-app-client.html` profile iframes for `type=name` and `type=avatar`.
- Keep the game within existing package boundaries and preserve touch/keyboard accessibility and compact landscape behavior.

## Approaches

1. **Player cards above a compact board (chosen):** keeps both identities visible while preserving the established board-first flow and working naturally on mobile.
2. Player cards beside the board on wider screens: can retain a larger board but makes the layout tighter and less consistent across viewport sizes.
3. Build names or avatar URLs from participant IDs or inspect the host page: rejected because neither is a documented data source and direct parent access is prohibited.

## Design

In multiplayer, use the verified X/O participant IDs to construct the documented name and avatar profile iframe URLs. Present each in a compact player card above a centered board capped at approximately 320px. Preserve turn highlighting and the existing labels/status for standalone play. Keep iframe sizing and responsive layout contained within the Tic-Tac-Toe app.

## Left to the builder

Use the existing app patterns and shared UI styles where suitable. Add focused rendering coverage for the profile cards and verify the board remains responsive without changing the game or transport behavior.
