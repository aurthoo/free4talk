import { describe, expect, it } from 'vitest';
import { createInitialState, hasWinningLine, playMove } from './index';

// Independent encoding of the eight winning lines; the production table must agree.
const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
] as const;

describe('tic-tac-toe rules', () => {
  it('starts with an empty board and X to move', () => {
    expect(createInitialState()).toEqual({
      board: Array(9).fill(null), nextPlayer: 'X', status: 'playing', winner: null,
    });
  });

  it('alternates turns and detects a winning row', () => {
    let state = createInitialState();
    for (const move of [0, 3, 1, 4, 2]) state = playMove(state, move);
    expect(state.status).toBe('won');
    expect(state.winner).toBe('X');
  });

  it('ignores occupied and out-of-range cells', () => {
    const initial = createInitialState();
    const afterFirst = playMove(initial, 0);
    expect(playMove(afterFirst, 0)).toBe(afterFirst);
    expect(playMove(afterFirst, 9)).toBe(afterFirst);
    expect(playMove(afterFirst, -1)).toBe(afterFirst);
  });

  it('detects a draw', () => {
    let state = createInitialState();
    for (const move of [0, 1, 2, 4, 3, 5, 7, 6, 8]) state = playMove(state, move);
    expect(state.status).toBe('draw');
    expect(state.winner).toBeNull();
  });

  it('does not allow moves after the game ends', () => {
    let state = createInitialState();
    for (const move of [0, 3, 1, 4, 2]) state = playMove(state, move);
    expect(playMove(state, 8)).toBe(state);
  });
});

describe('hasWinningLine', () => {
  it('detects every winning line for X and rejects the other mark', () => {
    for (const line of WIN_LINES) {
      const board: Array<'X' | 'O' | null> = Array(9).fill(null);
      for (const index of line) board[index] = 'X';
      expect(hasWinningLine(board, 'X')).toBe(true);
      expect(hasWinningLine(board, 'O')).toBe(false);
    }
  });

  it('detects every winning line for O and rejects the other mark', () => {
    for (const line of WIN_LINES) {
      const board: Array<'X' | 'O' | null> = Array(9).fill(null);
      for (const index of line) board[index] = 'O';
      expect(hasWinningLine(board, 'O')).toBe(true);
      expect(hasWinningLine(board, 'X')).toBe(false);
    }
  });

  it('returns false for boards without a winning line', () => {
    expect(hasWinningLine(Array(9).fill(null), 'X')).toBe(false);
    const drawBoard: Array<'X' | 'O' | null> = ['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X'];
    expect(hasWinningLine(drawBoard, 'X')).toBe(false);
    expect(hasWinningLine(drawBoard, 'O')).toBe(false);
  });
});
