import { describe, expect, it } from 'vitest';
import {
  createTicTacToeMultiplayerState,
  isTicTacToeMoveAction,
  isTicTacToeMultiplayerAction,
  isTicTacToeMultiplayerState,
  reduceTicTacToeMultiplayerState,
  validateTicTacToeMove,
} from './multiplayer';
import { createInitialState, playMove } from './index';

function completedGame() {
  const initial = createTicTacToeMultiplayerState('owner', 'guest');
  const moves: Array<[number, string]> = [
    [0, 'owner'], [3, 'guest'], [1, 'owner'], [4, 'guest'], [2, 'owner'],
  ];
  return moves.reduce((state, [index, sender]) =>
    reduceTicTacToeMultiplayerState(state, { type: 'MOVE', index }, sender), initial);
}

describe('Tic-Tac-Toe multiplayer rules', () => {
  it('assigns X to OWNER and O to GUEST', () => {
    expect(createTicTacToeMultiplayerState('owner', 'guest')).toEqual({
      game: { board: Array(9).fill(null), nextPlayer: 'X', status: 'playing', winner: null },
      players: { X: 'owner', O: 'guest' },
      round: 1,
      rematch: { status: 'none', requestedBy: null },
    });
  });

  it('requires two distinct non-empty player IDs', () => {
    expect(() => createTicTacToeMultiplayerState('', 'guest')).toThrow();
    expect(() => createTicTacToeMultiplayerState('same', 'same')).toThrow();
  });

  it('validates move and rematch action payloads', () => {
    expect(isTicTacToeMoveAction({ type: 'MOVE', index: 4 })).toBe(true);
    expect(isTicTacToeMoveAction({ type: 'MOVE', index: 9 })).toBe(false);
    expect(isTicTacToeMultiplayerAction({ type: 'REMATCH_REQUEST' })).toBe(true);
    expect(isTicTacToeMultiplayerAction({ type: 'RESET' })).toBe(false);
  });

  it('allows only the player whose mark is active to move', () => {
    const state = createTicTacToeMultiplayerState('owner', 'guest');
    expect(validateTicTacToeMove(state, { type: 'MOVE', index: 0 }, 'owner')).toBe(true);
    expect(validateTicTacToeMove(state, { type: 'MOVE', index: 0 }, 'guest')).toBe(false);
  });

  it('reduces valid moves and rejects occupied cells or out-of-turn actions', () => {
    const initial = createTicTacToeMultiplayerState('owner', 'guest');
    const afterOwner = reduceTicTacToeMultiplayerState(initial, { type: 'MOVE', index: 0 }, 'owner');
    expect(afterOwner.game.board[0]).toBe('X');
    expect(afterOwner.game.nextPlayer).toBe('O');
    expect(reduceTicTacToeMultiplayerState(afterOwner, { type: 'MOVE', index: 1 }, 'owner')).toBe(afterOwner);
    const afterGuest = reduceTicTacToeMultiplayerState(afterOwner, { type: 'MOVE', index: 1 }, 'guest');
    expect(afterGuest.game.board[1]).toBe('O');
  });

  it('validates replicated state including rematch metadata', () => {
    const state = createTicTacToeMultiplayerState('owner', 'guest');
    expect(isTicTacToeMultiplayerState(state)).toBe(true);
    expect(isTicTacToeMultiplayerState({ ...state, players: { X: 'owner', O: 'owner' } })).toBe(false);
    expect(isTicTacToeMultiplayerState({ ...state, game: { ...state.game, board: [null] } })).toBe(false);
    expect(isTicTacToeMultiplayerState({ ...state, rematch: { status: 'pending', requestedBy: null } })).toBe(false);
    expect(isTicTacToeMultiplayerState({
      ...state,
      game: { ...state.game, board: ['X', null, null, null, null, null, null, null, null] },
    })).toBe(false);
    expect(isTicTacToeMultiplayerState({
      ...state,
      game: { ...state.game, board: ['X', null, null, null, null, null, null, null, null], nextPlayer: 'X' },
    })).toBe(false);
    expect(isTicTacToeMultiplayerState({
      ...state,
      game: { ...state.game, board: ['X', 'X', 'X', 'O', 'O', null, null, null, null], status: 'playing' },
    })).toBe(false);
    expect(isTicTacToeMultiplayerState({
      ...state,
      game: { ...state.game, board: ['X', 'X', 'X', 'O', 'O', null, null, null, null], nextPlayer: 'O', status: 'won', winner: 'X' },
      rematch: { status: 'pending', requestedBy: 'owner' },
    })).toBe(true);
    expect(isTicTacToeMultiplayerState({
      ...state,
      rematch: { status: 'pending', requestedBy: 'owner' },
    })).toBe(false);
  });

  it('requires a terminal game and opponent consent for rematches', () => {
    const initial = createTicTacToeMultiplayerState('owner', 'guest');
    expect(validateTicTacToeMove(initial, { type: 'REMATCH_REQUEST' }, 'owner')).toBe(false);
    const finished = completedGame();
    expect(finished.game.status).toBe('won');
    expect(validateTicTacToeMove(finished, { type: 'REMATCH_REQUEST' }, 'owner')).toBe(true);
    const requested = reduceTicTacToeMultiplayerState(finished, { type: 'REMATCH_REQUEST' }, 'owner');
    expect(requested.rematch).toEqual({ status: 'pending', requestedBy: 'owner' });
    expect(validateTicTacToeMove(requested, { type: 'REMATCH_ACCEPT' }, 'owner')).toBe(false);
    expect(validateTicTacToeMove(requested, { type: 'REMATCH_ACCEPT' }, 'guest')).toBe(true);
  });

  it('starts the next round only after acceptance; supports decline and cancellation', () => {
    const finished = completedGame();
    const requested = reduceTicTacToeMultiplayerState(finished, { type: 'REMATCH_REQUEST' }, 'owner');
    const declined = reduceTicTacToeMultiplayerState(requested, { type: 'REMATCH_DECLINE' }, 'guest');
    expect(declined.game).toBe(finished.game);
    expect(declined.rematch).toEqual({ status: 'none', requestedBy: null });

    const requestedAgain = reduceTicTacToeMultiplayerState(declined, { type: 'REMATCH_REQUEST' }, 'guest');
    const cancelled = reduceTicTacToeMultiplayerState(requestedAgain, { type: 'REMATCH_CANCEL' }, 'guest');
    expect(cancelled.rematch.status).toBe('none');

    const pending = reduceTicTacToeMultiplayerState(finished, { type: 'REMATCH_REQUEST' }, 'owner');
    const accepted = reduceTicTacToeMultiplayerState(pending, { type: 'REMATCH_ACCEPT' }, 'guest');
    expect(accepted.round).toBe(2);
    expect(accepted.game.status).toBe('playing');
    expect(accepted.game.board).toEqual(Array(9).fill(null));
    expect(accepted.rematch).toEqual({ status: 'none', requestedBy: null });
  });
  it('rejects unauthorized, duplicate, and stale rematch actions without changing state', () => {
    const finished = completedGame();

    expect(validateTicTacToeMove(finished, { type: 'REMATCH_REQUEST' }, 'spectator')).toBe(false);
    expect(reduceTicTacToeMultiplayerState(finished, { type: 'REMATCH_REQUEST' }, 'spectator')).toBe(finished);

    const pending = reduceTicTacToeMultiplayerState(finished, { type: 'REMATCH_REQUEST' }, 'owner');
    expect(validateTicTacToeMove(pending, { type: 'REMATCH_REQUEST' }, 'guest')).toBe(false);
    expect(reduceTicTacToeMultiplayerState(pending, { type: 'REMATCH_REQUEST' }, 'guest')).toBe(pending);

    const nextRound = reduceTicTacToeMultiplayerState(pending, { type: 'REMATCH_ACCEPT' }, 'guest');
    expect(validateTicTacToeMove(nextRound, { type: 'REMATCH_ACCEPT' }, 'guest')).toBe(false);
    expect(reduceTicTacToeMultiplayerState(nextRound, { type: 'REMATCH_ACCEPT' }, 'guest')).toBe(nextRound);
    expect(validateTicTacToeMove(nextRound, { type: 'REMATCH_CANCEL' }, 'owner')).toBe(false);
    expect(reduceTicTacToeMultiplayerState(nextRound, { type: 'REMATCH_CANCEL' }, 'owner')).toBe(nextRound);
  });

  it('replicates every winning line consistently with local move handling', () => {
    const winLines: ReadonlyArray<Readonly<[number, number, number]>> = [
      [0, 1, 2], [3, 4, 5], [6, 7, 8],
      [0, 3, 6], [1, 4, 7], [2, 5, 8],
      [0, 4, 8], [2, 4, 6],
    ];
    for (const line of winLines) {
      // X plays the three line cells; O plays two filler cells (two marks can
      // never complete a line), so local and replicated paths see the same
      // winning position through independent rule implementations.
      const fillers = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((i) => !line.includes(i)).slice(0, 2);
      const moves: Array<{ index: number; sender: string }> = [
        { index: line[0], sender: 'owner' },
        { index: fillers[0]!, sender: 'guest' },
        { index: line[1], sender: 'owner' },
        { index: fillers[1]!, sender: 'guest' },
        { index: line[2], sender: 'owner' },
      ];
      let local = createInitialState();
      let replicated = createTicTacToeMultiplayerState('owner', 'guest');
      for (const move of moves) {
        local = playMove(local, move.index);
        replicated = reduceTicTacToeMultiplayerState(
          replicated, { type: 'MOVE', index: move.index }, move.sender,
        );
      }
      expect(local.status).toBe('won');
      expect(local.winner).toBe('X');
      expect(replicated.game.status).toBe('won');
      expect(replicated.game.winner).toBe('X');
      expect(replicated.game.board).toEqual(local.board);
      // The replicated-state guard accepts the position and rejects a forged
      // winner-less version of the same board.
      expect(isTicTacToeMultiplayerState(replicated)).toBe(true);
      expect(isTicTacToeMultiplayerState({
        ...replicated,
        game: { ...replicated.game, winner: null },
      })).toBe(false);
    }
  });

});
