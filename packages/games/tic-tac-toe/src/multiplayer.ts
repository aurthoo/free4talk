import type { PlayerId } from '@free4talk/game-sdk';
import { createInitialState, playMove, type TicTacToeState } from './index';

export interface TicTacToeMultiplayerState {
  readonly game: TicTacToeState;
  readonly players: Readonly<{ X: PlayerId; O: PlayerId }>;
  readonly round: number;
  readonly rematch: Readonly<{
    status: 'none' | 'pending';
    requestedBy: PlayerId | null;
  }>;
}

export type TicTacToeMultiplayerAction =
  | { readonly type: 'MOVE'; readonly index: number }
  | { readonly type: 'REMATCH_REQUEST' }
  | { readonly type: 'REMATCH_ACCEPT' }
  | { readonly type: 'REMATCH_DECLINE' }
  | { readonly type: 'REMATCH_CANCEL' };

/** Backwards-compatible name retained for consumers of the initial multiplayer API. */
export type TicTacToeMoveAction = TicTacToeMultiplayerAction;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createTicTacToeMultiplayerState(
  ownerId: PlayerId,
  guestId: PlayerId,
): TicTacToeMultiplayerState {
  if (!ownerId.trim() || !guestId.trim() || ownerId === guestId) {
    throw new Error('Tic-Tac-Toe requires two distinct participant IDs.');
  }
  return {
    game: createInitialState(),
    players: { X: ownerId, O: guestId },
    round: 1,
    rematch: { status: 'none', requestedBy: null },
  };
}

export function isTicTacToeMoveAction(value: unknown): value is Extract<TicTacToeMultiplayerAction, { type: 'MOVE' }> {
  return isRecord(value) &&
    value.type === 'MOVE' &&
    Number.isInteger(value.index) &&
    (value.index as number) >= 0 &&
    (value.index as number) <= 8;
}

export function isTicTacToeMultiplayerAction(value: unknown): value is TicTacToeMultiplayerAction {
  if (isTicTacToeMoveAction(value)) return true;
  return isRecord(value) && (
    value.type === 'REMATCH_REQUEST' ||
    value.type === 'REMATCH_ACCEPT' ||
    value.type === 'REMATCH_DECLINE' ||
    value.type === 'REMATCH_CANCEL'
  );
}

const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
] as const;

function hasWinningLine(board: readonly unknown[], mark: 'X' | 'O'): boolean {
  return WIN_LINES.some(([a, b, c]) =>
    board[a] === mark && board[b] === mark && board[c] === mark,
  );
}

function isValidGameState(game: Record<string, unknown>): boolean {
  if (!Array.isArray(game.board) || game.board.length !== 9 ||
    !game.board.every((cell) => cell === null || cell === 'X' || cell === 'O') ||
    (game.nextPlayer !== 'X' && game.nextPlayer !== 'O') ||
    !['playing', 'won', 'draw'].includes(String(game.status)) ||
    !(game.winner === null || game.winner === 'X' || game.winner === 'O')) return false;

  const xCount = game.board.filter((cell) => cell === 'X').length;
  const oCount = game.board.filter((cell) => cell === 'O').length;
  if (xCount < oCount || xCount > oCount + 1) return false;
  if (game.nextPlayer !== (xCount === oCount ? 'X' : 'O')) return false;

  const xWins = hasWinningLine(game.board, 'X');
  const oWins = hasWinningLine(game.board, 'O');
  if (xWins && oWins) return false;
  if (game.winner !== (xWins ? 'X' : oWins ? 'O' : null)) return false;
  if (xWins && xCount !== oCount + 1) return false;
  if (oWins && xCount !== oCount) return false;

  const full = game.board.every((cell) => cell !== null);
  if (game.status === 'playing') return !xWins && !oWins && !full;
  if (game.status === 'won') return xWins || oWins;
  return full && !xWins && !oWins;
}

export function isTicTacToeMultiplayerState(
  value: unknown,
): value is TicTacToeMultiplayerState {
  if (!isRecord(value) || !isRecord(value.players) || !isRecord(value.game) ||
    !isRecord(value.rematch)) return false;
  const players = value.players;
  const game = value.game;
  const rematch = value.rematch;
  if (
    typeof players.X !== 'string' || !players.X.trim() ||
    typeof players.O !== 'string' || !players.O.trim() ||
    players.X === players.O ||
    !Number.isSafeInteger(value.round) || (value.round as number) < 1 ||
    !isValidGameState(game) ||
    (rematch.status !== 'none' && rematch.status !== 'pending') ||
    !(rematch.requestedBy === null || rematch.requestedBy === players.X || rematch.requestedBy === players.O) ||
    (rematch.status === 'none' && rematch.requestedBy !== null) ||
    (rematch.status === 'pending' && (rematch.requestedBy === null || game.status === 'playing'))
  ) return false;
  return true;
}

/** True when the sender currently holds the X or O seat in this game state. */
export function isTicTacToeParticipant(state: TicTacToeMultiplayerState, senderId: PlayerId): boolean {
  return state.players.X === senderId || state.players.O === senderId;
}

export function validateTicTacToeMove(
  state: TicTacToeMultiplayerState,
  action: TicTacToeMultiplayerAction,
  senderId: PlayerId,
): boolean {
  if (!isTicTacToeParticipant(state, senderId)) return false;
  switch (action.type) {
    case 'MOVE':
      return isTicTacToeMoveAction(action) &&
        state.players[state.game.nextPlayer] === senderId &&
        state.game.status === 'playing' &&
        state.game.board[action.index] === null;
    case 'REMATCH_REQUEST':
      return state.game.status !== 'playing' && state.rematch.status === 'none';
    case 'REMATCH_ACCEPT':
    case 'REMATCH_DECLINE':
      return state.rematch.status === 'pending' && state.rematch.requestedBy !== senderId;
    case 'REMATCH_CANCEL':
      return state.rematch.status === 'pending' && state.rematch.requestedBy === senderId;
  }
}

export function reduceTicTacToeMultiplayerState(
  state: TicTacToeMultiplayerState,
  action: TicTacToeMultiplayerAction,
  senderId: PlayerId,
): TicTacToeMultiplayerState {
  if (!validateTicTacToeMove(state, action, senderId)) return state;
  switch (action.type) {
    case 'MOVE':
      return { ...state, game: playMove(state.game, action.index) };
    case 'REMATCH_REQUEST':
      return { ...state, rematch: { status: 'pending', requestedBy: senderId } };
    case 'REMATCH_ACCEPT':
      return {
        ...state,
        game: createInitialState(),
        round: state.round + 1,
        rematch: { status: 'none', requestedBy: null },
      };
    case 'REMATCH_DECLINE':
    case 'REMATCH_CANCEL':
      return { ...state, rematch: { status: 'none', requestedBy: null } };
  }
}
