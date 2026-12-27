export type Mark = 'X' | 'O';
export type Cell = Mark | null;
export interface TicTacToeState {
  readonly board: readonly Cell[];
  readonly nextPlayer: Mark;
  readonly status: 'playing' | 'won' | 'draw';
  readonly winner: Mark | null;
}

const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
] as const;

/** Shared winning-line rule used by local move evaluation and replicated-state validation. */
export function hasWinningLine(board: readonly unknown[], mark: Mark): boolean {
  return WIN_LINES.some(([a, b, c]) =>
    board[a] === mark && board[b] === mark && board[c] === mark,
  );
}

export function createInitialState(): TicTacToeState {
  return { board: Array<Cell>(9).fill(null), nextPlayer: 'X', status: 'playing', winner: null };
}

export function playMove(state: TicTacToeState, index: number): TicTacToeState {
  if (!Number.isInteger(index) || index < 0 || index > 8) return state;
  if (state.status !== 'playing' || state.board[index] !== null) return state;

  const board = [...state.board];
  board[index] = state.nextPlayer;
  const winner = hasWinningLine(board, state.nextPlayer) ? state.nextPlayer : null;
  const draw = winner === null && board.every((cell) => cell !== null);

  return {
    board,
    nextPlayer: state.nextPlayer === 'X' ? 'O' : 'X',
    status: winner ? 'won' : draw ? 'draw' : 'playing',
    winner,
  };
}
