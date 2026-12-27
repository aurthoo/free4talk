import { describe, expect, it } from 'vitest';
import {
  createChessStateFromFen,
  createInitialChessState,
  getLegalChessMoves,
  isChessState,
  playChessMove,
  type ChessMove,
} from './index';

function playMoves(moves: readonly ChessMove[]) {
  return moves.reduce(playChessMove, createInitialChessState());
}

describe('chess rules', () => {
  it('starts from the standard position', () => {
    expect(createInitialChessState()).toEqual({
      initialFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      moves: [],
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      turn: 'w',
      status: 'playing',
      winner: null,
      lastMove: null,
    });
  });

  it('lists only legal moves from a selected square', () => {
    expect(getLegalChessMoves(createInitialChessState(), 'e2')).toEqual([
      { from: 'e2', to: 'e3' },
      { from: 'e2', to: 'e4' },
    ]);
  });

  it('applies kingside castling', () => {
    const state = playMoves([
      { from: 'e2', to: 'e4' },
      { from: 'e7', to: 'e5' },
      { from: 'g1', to: 'f3' },
      { from: 'b8', to: 'c6' },
      { from: 'f1', to: 'c4' },
      { from: 'g8', to: 'f6' },
      { from: 'e1', to: 'g1' },
    ]);

    expect(state.lastMove).toEqual({ from: 'e1', to: 'g1' });
    expect(state.fen.split(' ')[0]).toBe('r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQ1RK1');
  });

  it('applies an en-passant capture', () => {
    const state = playMoves([
      { from: 'e2', to: 'e4' },
      { from: 'a7', to: 'a6' },
      { from: 'e4', to: 'e5' },
      { from: 'd7', to: 'd5' },
      { from: 'e5', to: 'd6' },
    ]);

    expect(state.lastMove).toEqual({ from: 'e5', to: 'd6' });
    expect(state.fen.split(' ')[0]).toBe('rnbqkbnr/1pp1pppp/p2P4/8/8/8/PPPP1PPP/RNBQKBNR');
  });

  it('promotes a pawn to the selected piece', () => {
    const state = createChessStateFromFen('7k/P7/8/8/8/8/8/7K w - - 0 1');
    const promoted = playChessMove(state, { from: 'a7', to: 'a8', promotion: 'q' });

    expect(promoted.fen.split(' ')[0]).toBe('Q6k/8/8/8/8/8/8/7K');
    expect(promoted.lastMove).toEqual({ from: 'a7', to: 'a8', promotion: 'q' });
  });

  it('rejects illegal moves without changing state', () => {
    const initial = createInitialChessState();

    expect(playChessMove(initial, { from: 'e2', to: 'e5' })).toBe(initial);
  });

  it('detects checkmate and its winner', () => {
    const state = playMoves([
      { from: 'f2', to: 'f3' },
      { from: 'e7', to: 'e5' },
      { from: 'g2', to: 'g4' },
      { from: 'd8', to: 'h4' },
    ]);

    expect(state.status).toBe('checkmate');
    expect(state.winner).toBe('b');
  });

  it('detects stalemate from a restored FEN', () => {
    const state = createChessStateFromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');

    expect(state.status).toBe('draw');
    expect(state.winner).toBeNull();
  });

  it('detects threefold repetition', () => {
    const cycle: ChessMove[] = [
      { from: 'g1', to: 'f3' },
      { from: 'g8', to: 'f6' },
      { from: 'f3', to: 'g1' },
      { from: 'f6', to: 'g8' },
    ];
    const state = playMoves([...cycle, ...cycle]);

    expect(state.status).toBe('draw');
    expect(state.winner).toBeNull();
  });

  it('rejects inconsistent state snapshots', () => {
    const initial = createInitialChessState();

    expect(isChessState(initial)).toBe(true);
    expect(isChessState({ ...initial, fen: 'invalid' })).toBe(false);
    expect(isChessState({ ...initial, turn: 'b' })).toBe(false);
  });
});
