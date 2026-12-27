import { describe, expect, it } from 'vitest';
import {
  createChessMultiplayerState,
  isChessMultiplayerAction,
  isChessMultiplayerState,
  reduceChessMultiplayerState,
  validateChessMultiplayerAction,
  type ChessMultiplayerAction,
  type ChessMultiplayerState,
} from './multiplayer';

const ownerId = 'owner-1';
const guestId = 'guest-1';

function createAcceptedMatch(minutes: 3 | 5 | 10 = 5): ChessMultiplayerState {
  const state = createChessMultiplayerState(ownerId, guestId);
  const challenged = reduceChessMultiplayerState(
    state,
    { type: 'CHALLENGE', timeControlMinutes: minutes },
    ownerId,
    1_000,
  );
  return reduceChessMultiplayerState(
    challenged,
    { type: 'ACCEPT_CHALLENGE' },
    guestId,
    2_000,
  );
}

function apply(
  state: ChessMultiplayerState,
  action: ChessMultiplayerAction,
  senderId: string,
  nowMs: number,
): ChessMultiplayerState {
  expect(validateChessMultiplayerAction(state, action, senderId, nowMs)).toBe(true);
  return reduceChessMultiplayerState(state, action, senderId, nowMs);
}

describe('chess multiplayer rules', () => {
  it('assigns White to OWNER and Black to GUEST', () => {
    const state = createChessMultiplayerState(ownerId, guestId);

    expect(state.ownerId).toBe(ownerId);
    expect(state.guestId).toBe(guestId);
    expect(state.phase).toBe('lobby');
    expect(isChessMultiplayerState(state)).toBe(true);
  });

  it('requires GUEST acceptance before starting the clocks', () => {
    const lobby = createChessMultiplayerState(ownerId, guestId);
    const pending = apply(
      lobby,
      { type: 'CHALLENGE', timeControlMinutes: 5 },
      ownerId,
      1_000,
    );

    expect(pending.phase).toBe('challenge-pending');
    expect(pending.whiteMs).toBe(300_000);
    expect(pending.blackMs).toBe(300_000);
    expect(pending.turnStartedAtMs).toBeNull();
    expect(validateChessMultiplayerAction(pending, { type: 'MOVE', move: { from: 'e2', to: 'e4' } }, ownerId, 1_500)).toBe(false);

    const playing = apply(pending, { type: 'ACCEPT_CHALLENGE' }, guestId, 2_000);
    expect(playing.phase).toBe('playing');
    expect(playing.turnStartedAtMs).toBe(2_000);
  });

  it('cancels, declines, and expires pending challenges', () => {
    const lobby = createChessMultiplayerState(ownerId, guestId);
    const pending = reduceChessMultiplayerState(
      lobby,
      { type: 'CHALLENGE', timeControlMinutes: 3 },
      ownerId,
      1_000,
    );
    const cancelled = apply(pending, { type: 'CANCEL_CHALLENGE' }, ownerId, 2_000);
    expect(cancelled.phase).toBe('lobby');

    const pendingAgain = reduceChessMultiplayerState(
      cancelled,
      { type: 'CHALLENGE', timeControlMinutes: 10 },
      ownerId,
      3_000,
    );
    const declined = apply(pendingAgain, { type: 'DECLINE_CHALLENGE' }, guestId, 4_000);
    expect(declined.phase).toBe('lobby');

    const expiredChallenge = reduceChessMultiplayerState(
      declined,
      { type: 'CHALLENGE', timeControlMinutes: 5 },
      ownerId,
      5_000,
    );
    expect(validateChessMultiplayerAction(
      expiredChallenge,
      { type: 'ACCEPT_CHALLENGE' },
      guestId,
      65_000,
    )).toBe(false);
    const expired = apply(
      expiredChallenge,
      { type: 'EXPIRE_CHALLENGE' },
      ownerId,
      65_000,
    );
    expect(expired.phase).toBe('lobby');
  });

  it('rejects duplicate challenges and stale challenge actions', () => {
    const lobby = createChessMultiplayerState(ownerId, guestId);
    const pending = reduceChessMultiplayerState(
      lobby,
      { type: 'CHALLENGE', timeControlMinutes: 5 },
      ownerId,
      1_000,
    );

    expect(validateChessMultiplayerAction(
      pending,
      { type: 'CHALLENGE', timeControlMinutes: 3 },
      ownerId,
      2_000,
    )).toBe(false);
    const playing = reduceChessMultiplayerState(
      pending,
      { type: 'ACCEPT_CHALLENGE' },
      guestId,
      2_000,
    );
    expect(validateChessMultiplayerAction(
      playing,
      { type: 'ACCEPT_CHALLENGE' },
      guestId,
      2_001,
    )).toBe(false);
  });

  it('allows only the current player to make a legal move', () => {
    const state = createAcceptedMatch();
    const move = { type: 'MOVE', move: { from: 'e2', to: 'e4' } } as const;

    expect(validateChessMultiplayerAction(state, move, guestId, 3_000)).toBe(false);
    expect(validateChessMultiplayerAction(
      state,
      { type: 'MOVE', move: { from: 'e2', to: 'e5' } },
      ownerId,
      3_000,
    )).toBe(false);

    const afterOwner = apply(state, move, ownerId, 3_500);
    expect(afterOwner.game.turn).toBe('b');
    expect(afterOwner.whiteMs).toBe(298_500);
    expect(afterOwner.blackMs).toBe(300_000);
    expect(afterOwner.turnStartedAtMs).toBe(3_500);

    const afterGuest = apply(
      afterOwner,
      { type: 'MOVE', move: { from: 'e7', to: 'e5' } },
      guestId,
      5_000,
    );
    expect(afterGuest.game.turn).toBe('w');
    expect(afterGuest.blackMs).toBe(298_500);
  });

  it('rejects forged clock values and moves submitted after time expires', () => {
    const state = createAcceptedMatch(3);
    const forgedMove = {
      type: 'MOVE',
      move: { from: 'e2', to: 'e4' },
      whiteMs: 999_999,
    };

    expect(isChessMultiplayerAction(forgedMove)).toBe(false);
    expect(validateChessMultiplayerAction(
      state,
      { type: 'MOVE', move: { from: 'e2', to: 'e4' } },
      ownerId,
      182_000,
    )).toBe(false);
  });

  it('handles draw offers, acceptance, and decline', () => {
    const state = createAcceptedMatch();
    const offered = apply(state, { type: 'OFFER_DRAW' }, ownerId, 3_000);
    expect(offered.drawOfferBy).toBe(ownerId);

    const declined = apply(offered, { type: 'DECLINE_DRAW' }, guestId, 4_000);
    expect(declined.drawOfferBy).toBeNull();

    const reoffered = apply(declined, { type: 'OFFER_DRAW' }, guestId, 5_000);
    const agreed = apply(reoffered, { type: 'ACCEPT_DRAW' }, ownerId, 6_000);
    expect(agreed.phase).toBe('finished');
    expect(agreed.result).toEqual({ winner: null, reason: 'agreement' });
  });

  it('allows resignation only during an active match', () => {
    const state = createAcceptedMatch();
    const resigned = apply(state, { type: 'RESIGN' }, guestId, 3_000);

    expect(resigned.phase).toBe('finished');
    expect(resigned.result).toEqual({ winner: 'w', reason: 'resignation' });
    expect(validateChessMultiplayerAction(
      resigned,
      { type: 'RESIGN' },
      ownerId,
      4_000,
    )).toBe(false);
  });

  it('finishes with the correct result after checkmate', () => {
    let state = createAcceptedMatch();
    state = apply(state, { type: 'MOVE', move: { from: 'f2', to: 'f3' } }, ownerId, 3_000);
    state = apply(state, { type: 'MOVE', move: { from: 'e7', to: 'e5' } }, guestId, 4_000);
    state = apply(state, { type: 'MOVE', move: { from: 'g2', to: 'g4' } }, ownerId, 5_000);
    state = apply(state, { type: 'MOVE', move: { from: 'd8', to: 'h4' } }, guestId, 6_000);

    expect(state.phase).toBe('finished');
    expect(state.game.status).toBe('checkmate');
    expect(state.result).toEqual({ winner: 'b', reason: 'checkmate' });
    expect(isChessMultiplayerState(state)).toBe(true);
  });

  it('finishes as a draw after threefold repetition', () => {
    let state = createAcceptedMatch();
    const cycle: Array<[ChessMultiplayerAction, string]> = [
      [{ type: 'MOVE', move: { from: 'g1', to: 'f3' } }, ownerId],
      [{ type: 'MOVE', move: { from: 'g8', to: 'f6' } }, guestId],
      [{ type: 'MOVE', move: { from: 'f3', to: 'g1' } }, ownerId],
      [{ type: 'MOVE', move: { from: 'f6', to: 'g8' } }, guestId],
    ];
    let nowMs = 3_000;
    for (const [action, senderId] of [...cycle, ...cycle]) {
      state = apply(state, action, senderId, nowMs);
      nowMs += 1_000;
    }

    expect(state.phase).toBe('finished');
    expect(state.game.status).toBe('draw');
    expect(state.result).toEqual({ winner: null, reason: 'draw' });
    expect(isChessMultiplayerState(state)).toBe(true);
  });

  it('resolves timeout only after the active clock expires', () => {
    const state = createAcceptedMatch(3);
    expect(validateChessMultiplayerAction(
      state,
      { type: 'CLOCK_EXPIRED' },
      ownerId,
      181_999,
    )).toBe(false);

    const timedOut = apply(state, { type: 'CLOCK_EXPIRED' }, ownerId, 182_000);
    expect(timedOut.phase).toBe('finished');
    expect(timedOut.result).toEqual({ winner: 'b', reason: 'timeout' });
  });

  it('rejects malformed multiplayer state snapshots', () => {
    const state = createChessMultiplayerState(ownerId, guestId);

    expect(isChessMultiplayerState(state)).toBe(true);
    expect(isChessMultiplayerState({ ...state, guestId: ownerId })).toBe(false);
    expect(isChessMultiplayerState({ ...state, whiteMs: -1 })).toBe(false);
    expect(isChessMultiplayerState({ ...state, game: { ...state.game, fen: 'invalid' } })).toBe(false);
  });
});
