# Tic-Tac-Toe Player Identity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show each Free4Talk Tic-Tac-Toe player's real name and avatar above a more compact board.

**Architecture:** Add a small app-local player-card component that embeds the documented Free4Talk profile iframes. In multiplayer, `App` supplies the participant ID associated with each mark from the authoritative multiplayer snapshot; CSS keeps the cards above a board capped at 320px while preserving responsive behavior.

**Tech Stack:** React 19, TypeScript, CSS, Vitest, React server rendering.

**Spec:** `docs/superpowers/specs/2026-12-28-tic-tac-toe-player-identity-design.md`

## Global Constraints

- Reduce the board's maximum width to about 320px while retaining responsive sizing for narrow and short viewports.
- Show two compact player cards above the board, with each player's Free4Talk avatar, name, mark, and current-turn state.
- Obtain names and avatars using the documented Free4Talk profile iframe, addressed by IDs from the verified app-session roster.
- Do not alter game rules, multiplayer messages, or the Free4Talk bridge protocol.
- Do not infer names or image URLs from participant IDs, scrape the parent room UI, or read `window.parent`.
- Keep the game within existing package boundaries and preserve touch/keyboard accessibility and compact landscape behavior.

## Review Focus

- Participant IDs with URL-reserved characters must remain one `id` query parameter; cover with the profile-card URL test.
- A failed or inaccessible profile iframe must not hide its player mark or turn state; cover with profile-card server-render output assertions.
- X/O profile identity must come from the corresponding multiplayer `state.players` entry, including when the local player is O; cover in the multiplayer app-render test.
- Standalone mode must not render multiplayer profile cards; preserve and run the existing standalone app test.
- Narrow and short-landscape viewports must retain a usable board and player cards; preserve the existing constrained CSS sizing and inspect the final responsive rules.

---

### Task 1: Render Free4Talk player profiles above the compact board

**Files:**
- Create: `apps/tic-tac-toe/src/PlayerProfileCard.tsx`
- Create: `apps/tic-tac-toe/src/PlayerProfileCard.spec.tsx`
- Modify: `apps/tic-tac-toe/src/App.tsx`
- Modify: `apps/tic-tac-toe/src/App.spec.tsx`
- Modify: `apps/tic-tac-toe/src/styles.css`
- Modify: `e2e/tic-tac-toe.spec.ts`

**Interfaces:**
- `PlayerProfileCard` consumes `participantId: string`, `mark: 'X' | 'O'`, `label: 'You' | 'Opponent'`, and `isActive: boolean`.
- For both `name` and `avatar`, construct an iframe URL with `URL`/`URLSearchParams` using the documented base URL `https://www.free4talk.com/external-app-client.html` and the exact `type` and `id` parameters. Set a descriptive iframe `title` and the documented sandbox permissions.
- `App` gets each profile ID from `multiplayer.snapshot.state.players[player.mark]`; keep the existing `playerStatus` turn ordering and render no profile cards outside a ready multiplayer session.

- [ ] **Step 1: Write failing profile-card tests**

In `PlayerProfileCard.spec.tsx`, server-render the card with a participant ID containing `&` and assert the avatar and name iframe URLs retain it as a single encoded `id`, both frames have descriptive titles, and the mark/turn state remains present in the HTML.

- [ ] **Step 2: Run the focused test and confirm it fails**

Run: `cd apps/tic-tac-toe && bun run test src/PlayerProfileCard.spec.tsx`
Expected: FAIL because `PlayerProfileCard` does not exist yet.

- [ ] **Step 3: Implement `PlayerProfileCard`**

Create the name and avatar iframe URLs from the documented Free4Talk profile endpoint. Keep the mark and active/waiting indicator outside the iframes so they remain visible if profile content is unavailable.

- [ ] **Step 4: Run the profile-card test and confirm it passes**

Run: `cd apps/tic-tac-toe && bun run test src/PlayerProfileCard.spec.tsx`
Expected: PASS.

- [ ] **Step 5: Write a failing app-render test for multiplayer identity mapping**

Add a focused multiplayer render test with distinct owner/guest IDs and the guest assigned O. Assert that the cards use the `state.players` ID associated with each mark; extend the standalone test to assert it has no profile iframes.

- [ ] **Step 6: Run the app-render test and confirm it fails**

Run: `cd apps/tic-tac-toe && bun run test src/App.spec.tsx`
Expected: FAIL because multiplayer profile cards are not connected to the app yet.

- [ ] **Step 7: Integrate the cards and compact responsive sizing**

Render the new card for each existing `playerStatus` entry, passing the participant ID indexed by its mark. Set the board's maximum width to 320px across regular, mobile, and intermediate landscape rules while retaining viewport-constrained short-landscape sizing. Keep the two cards above the centered board and preserve current status/turn behavior. Add an end-to-end check that measures the board at 700×650 and enforces the 320px cap.

- [ ] **Step 8: Run targeted and required repository validation**

Run: `bun run typecheck && bun run lint && bun run test && bun run build`, plus the targeted Playwright test `keeps the board capped at 320px on narrow landscape screens`.
Expected: all commands pass; inspect the final diff to confirm only the Tic-Tac-Toe UI, its tests, and these design/plan docs are present.
