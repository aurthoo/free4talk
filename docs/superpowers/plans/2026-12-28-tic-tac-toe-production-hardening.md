# Tic-Tac-Toe Production Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the remaining multiplayer authorization and terminal-turn UI gaps, and make the browser recovery checks runnable and repeatable.

**Architecture:** Keep the OWNER-authoritative model and host protocol unchanged. Add a generic participant-authorization guard for snapshot requests, derive profile activity from the game phase, and share the winning-line rule between local play and multiplayer snapshot validation. Repair the Playwright app-server command and add browser coverage for the bootstrap retry path introduced in the latest pull.

**Tech Stack:** TypeScript, React, Vitest, Nx, Playwright, Bun.

**Spec:** `docs/architecture/multiplayer-sessions.md` and `docs/game-development/standard.md`.

## Global Constraints

- “The authenticated host `from` value is authoritative for sender identity.”
- “Reject wrong-session, wrong-sender, malformed, duplicate, stale, out-of-order, illegal, and phase-incompatible messages.”
- “Spectators are read-only unless a game explicitly defines and validates another role.”
- “Make terminal-state rules authoritative and deterministic.”
- “Bound automatic retries and expose a clear retry state when recovery is exhausted.”
- Keep the Free4Talk protocol and OWNER authority model unchanged; the OWNER is not a trusted server.
- Preserve package boundaries and keep game rules deterministic and independent of React, the DOM, and Free4Talk.

## Review Focus

- A snapshot request from a host-authenticated but unassigned participant must not receive a state snapshot; test in Task 2.
- A valid guest reconnecting with a restarted sequence must still receive the current snapshot; test in Task 2.
- After either X or O wins, neither player card may claim it is that player's turn; test in Task 3.
- After a draw, neither player card may claim it is that player's turn; test in Task 3.
- Every winning line must produce consistent results in local move handling and replicated-state validation after the shared helper is introduced; test in Task 4.

---

### Task 1: Make bootstrap recovery verifiable in browser tests

**Files:**
- Modify: `playwright.config.ts`
- Modify: `e2e/tic-tac-toe.multiplayer.spec.ts`
- Test: `e2e/tic-tac-toe.multiplayer.spec.ts`

**Interfaces:**
- Update the Playwright `webServer.command` to use Bun's accepted `--cwd=apps/tic-tac-toe` form, preserving Vite host `127.0.0.1` and port `4174`.
- Extend the test-only `HostClient` with `setBootstrapResponseDelivery(enabled: boolean): void`; use `TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND` from `@free4talk/multiplayer` to selectively hold/release bootstrap responses.

- [ ] **Step 1: Add an E2E regression test for retrying a timed-out bootstrap**

Arm suppression before connecting peers so the first bootstrap round-trip cannot complete: create the OWNER client, call `owner.setBootstrapResponseDelivery(false)`, then create the GUEST client and call `connectPeer` on both clients. With delivery suppressed, the GUEST's retried bootstrap requests go unanswered; assert the GUEST reaches “Could not establish a room session” with a “Retry connection” button. Re-enable delivery on the OWNER, click retry on the GUEST, and assert both clients become “Multiplayer ready.”
Set this test's timeout to 60 seconds to allow the existing ten-attempt, 1.5-second retry window plus browser startup.

- [ ] **Step 2: Run the targeted E2E test and capture the expected startup failure**

Run: `bun run e2e -- e2e/tic-tac-toe.multiplayer.spec.ts --project=chromium-desktop`
Expected: Playwright fails before the test because the configured Bun `--cwd apps/tic-tac-toe` command exits.

- [ ] **Step 3: Correct the Playwright web-server command**

Use `bun --cwd=apps/tic-tac-toe run dev -- --host 127.0.0.1 --port 4174` so Playwright can start the app from a clean worktree.

- [ ] **Step 4: Run the targeted E2E suite**

Run: `bun run e2e -- e2e/tic-tac-toe.multiplayer.spec.ts --project=chromium-desktop`
Expected: all multiplayer browser cases pass, including the timeout/retry/recovery path.

- [ ] **Step 5: Commit the independently tested change**

```bash
git add playwright.config.ts e2e/tic-tac-toe.multiplayer.spec.ts
git commit -m "test(e2e): verify bootstrap retry recovery" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

### Task 2: Authorize snapshot requesters

**Files:**
- Modify: `packages/multiplayer/src/session.ts`
- Modify: `packages/multiplayer/src/session.test.ts`
- Modify: `packages/multiplayer/src/room-generation.integration.test.ts`
- Modify: `docs/architecture/multiplayer-sessions.md`
- Modify: `packages/games/tic-tac-toe/src/multiplayer.ts`
- Modify: `apps/tic-tac-toe/src/hooks/useFree4TalkTicTacToeSession.ts`
- Modify: `apps/tic-tac-toe/src/multiplayer-session.integration.spec.ts`

**Interfaces:**
- Add required `isAuthorizedParticipant: (state: TState, senderId: PlayerId) => boolean` to `AuthoritativeSessionOptions`.
- Rename the existing private `isPlayer` helper in `packages/games/tic-tac-toe/src/multiplayer.ts` to the exported `isTicTacToeParticipant(state: TicTacToeMultiplayerState, senderId: PlayerId): boolean` and use it both in the game action validator and the session hook. Do not add a second predicate with the same semantics.
- The OWNER must reject an unauthorized snapshot request before recording its sequence or sending a snapshot; report the existing `session.message_rejected` diagnostic with a bounded reason.

- [ ] **Step 1: Add failing coordinator tests**

Assert that an authorized GUEST request receives the current snapshot, while a request from an unassigned sender receives no response. Preserve the reconnect test where an authorized GUEST's sequence restarts.

- [ ] **Step 2: Run the focused tests and confirm the unauthorized request is not rejected**

Run: `bunx nx run multiplayer:test`
Expected: the new unauthorized-sender assertion fails because the OWNER currently sends a snapshot to any non-self sender.

- [ ] **Step 3: Add and wire the authorization predicate**

Check `isAuthorizedParticipant(snapshot.state, message.senderId)` in the snapshot-request branch before updating sender sequence state or responding. Supply the required predicate at every coordinator call site; use `isTicTacToeParticipant` for Tic-Tac-Toe and explicit fixture predicates in generic tests. `isTicTacToeParticipant` is the existing private `isPlayer` helper in `packages/games/tic-tac-toe/src/multiplayer.ts`, renamed and exported; `validateTicTacToeMove` keeps using it, so no duplicate predicate is introduced.
Document that only a current assigned player may request a snapshot in `docs/architecture/multiplayer-sessions.md`.

- [ ] **Step 4: Run coordinator and game integration tests**

Run: `bunx nx run-many -t test --projects=multiplayer,tic-tac-toe-core,tic-tac-toe`
Expected: all tests pass, including authorized reconnect recovery and unauthorized snapshot rejection.

- [ ] **Step 5: Run browser multiplayer regressions**

Run: `bun run e2e -- e2e/tic-tac-toe.multiplayer.spec.ts --project=chromium-desktop`
Expected: move authorization, reconnect recovery, and spectator-read-only cases pass.

- [ ] **Step 6: Commit the independently tested change**

```bash
git add packages/multiplayer/src/session.ts packages/multiplayer/src/session.test.ts packages/multiplayer/src/room-generation.integration.test.ts docs/architecture/multiplayer-sessions.md packages/games/tic-tac-toe/src/multiplayer.ts apps/tic-tac-toe/src/hooks/useFree4TalkTicTacToeSession.ts apps/tic-tac-toe/src/multiplayer-session.integration.spec.ts
git commit -m "fix(multiplayer): authorize snapshot requesters" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

### Task 3: Remove turn claims after a finished game

**Files:**
- Modify: `apps/tic-tac-toe/src/player-status.ts`
- Modify: `apps/tic-tac-toe/src/player-status.spec.ts`
- Modify: `apps/tic-tac-toe/src/App.tsx`
- Modify: `apps/tic-tac-toe/src/App.spec.tsx`

**Interfaces:**
- Change `getPlayerStatus` to accept `gameStatus: TicTacToeState['status']` in addition to the local mark and next mark.
- Import `TicTacToeState` as a type from `@free4talk/tic-tac-toe`.
- Set both returned `isActive` fields to `false` unless `gameStatus === 'playing'`.

- [ ] **Step 1: Add failing terminal-state status tests**

Cover both local-mark perspectives after a win and after a draw; assert both player statuses have `isActive: false`. Retain the existing active-turn assertions for X and O.

- [ ] **Step 2: Run the focused status tests and confirm they fail**

Run: `cd apps/tic-tac-toe && bun run test src/player-status.spec.ts`
Expected: the new terminal-state cases fail because status currently depends only on `nextPlayer`.

- [ ] **Step 3: Pass game status into the player-status helper**

Update `getPlayerStatus` and its `App` call site so turn activity is possible only during a playing game.

- [ ] **Step 4: Run the app tests**

Run: `cd apps/tic-tac-toe && bun run test`
Expected: all app tests pass and active-turn labels remain unchanged during play.

- [ ] **Step 5: Commit the independently tested change**

```bash
git add apps/tic-tac-toe/src/player-status.ts apps/tic-tac-toe/src/player-status.spec.ts apps/tic-tac-toe/src/App.tsx apps/tic-tac-toe/src/App.spec.tsx
git commit -m "fix(tic-tac-toe): clear turn status after game ends" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

### Task 4: Share winning-line validation

**Files:**
- Modify: `packages/games/tic-tac-toe/src/index.ts`
- Modify: `packages/games/tic-tac-toe/src/index.spec.ts`
- Modify: `packages/games/tic-tac-toe/src/multiplayer.ts`
- Modify: `packages/games/tic-tac-toe/src/multiplayer.spec.ts`

**Interfaces:**
- Export `hasWinningLine(board: readonly unknown[], mark: Mark): boolean` from the game rules module.
- Use that helper for both `playMove` winner detection and multiplayer snapshot-state validation; remove the duplicate winning-line table and local implementation.

- [ ] **Step 1: Add focused tests for the shared winning-line helper**

Cover all eight winning lines for X and O, and assert a non-winning board returns false.

- [ ] **Step 2: Run the focused tests and confirm the helper is missing**

Run: `bunx nx run tic-tac-toe-core:test`
Expected: the new import/test fails before the helper is implemented.

- [ ] **Step 3: Implement and use the shared helper**

Move the winning-line table and predicate into `index.ts`; call the predicate from both local move evaluation and multiplayer runtime state validation.

- [ ] **Step 4: Run game rules and multiplayer integration tests**

Run: `bunx nx run-many -t test --projects=tic-tac-toe-core,multiplayer,tic-tac-toe`
Expected: all tests pass and existing winner/state-guard behavior is preserved.

- [ ] **Step 5: Run release checks**

Run: `bun run ci`
Expected: all four commands pass.

- [ ] **Step 6: Commit the independently tested change**

```bash
git add packages/games/tic-tac-toe/src/index.ts packages/games/tic-tac-toe/src/index.spec.ts packages/games/tic-tac-toe/src/multiplayer.ts packages/games/tic-tac-toe/src/multiplayer.spec.ts
git commit -m "refactor(tic-tac-toe): share winning-line validation" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```
