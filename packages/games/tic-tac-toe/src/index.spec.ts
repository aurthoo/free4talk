import { describe, expect, it } from 'vitest';
import { createInitialState, playMove } from './index';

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
