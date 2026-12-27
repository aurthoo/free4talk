import { describe, expect, it } from 'vitest';
import {
  createTicTacToeMultiplayerState,
  isTicTacToeMoveAction,
  isTicTacToeMultiplayerState,
  reduceTicTacToeMultiplayerState,
  validateTicTacToeMove,
} from './multiplayer';

describe('Tic-Tac-Toe multiplayer rules', () => {
  it('assigns X to OWNER and O to GUEST', () => {
    expect(createTicTacToeMultiplayerState('owner', 'guest')).toEqual({
      game: {
        board: Array(9).fill(null),
        nextPlayer: 'X',
        status: 'playing',
        winner: null,
      },
      players: { X: 'owner', O: 'guest' },
    });
  });

  it('requires two distinct non-empty player IDs', () => {
    expect(() => createTicTacToeMultiplayerState('', 'guest')).toThrow();
    expect(() => createTicTacToeMultiplayerState('same', 'same')).toThrow();
  });

  it('validates move payloads and rejects malformed indexes', () => {
    expect(isTicTacToeMoveAction({ type: 'MOVE', index: 4 })).toBe(true);
    expect(isTicTacToeMoveAction({ type: 'MOVE', index: 9 })).toBe(false);
    expect(isTicTacToeMoveAction({ type: 'RESET' })).toBe(false);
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

  it('validates replicated multiplayer state before accepting snapshots', () => {
    const state = createTicTacToeMultiplayerState('owner', 'guest');
    expect(isTicTacToeMultiplayerState(state)).toBe(true);
    expect(isTicTacToeMultiplayerState({ ...state, players: { X: 'owner', O: 'owner' } })).toBe(false);
    expect(isTicTacToeMultiplayerState({ ...state, game: { ...state.game, board: [null] } })).toBe(false);
  });
});
