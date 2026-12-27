import type { PlayerId } from '@free4talk/game-sdk';
import { createInitialState, playMove, type TicTacToeState } from './index';

export interface TicTacToeMultiplayerState {
  readonly game: TicTacToeState;
  readonly players: Readonly<{ X: PlayerId; O: PlayerId }>;
}

export interface TicTacToeMoveAction {
  readonly type: 'MOVE';
  readonly index: number;
}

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
  };
}

export function isTicTacToeMoveAction(value: unknown): value is TicTacToeMoveAction {
  return isRecord(value) &&
    value.type === 'MOVE' &&
    Number.isInteger(value.index) &&
    (value.index as number) >= 0 &&
    (value.index as number) <= 8;
}

export function isTicTacToeMultiplayerState(
  value: unknown,
): value is TicTacToeMultiplayerState {
  if (!isRecord(value) || !isRecord(value.players) || !isRecord(value.game)) return false;
  const players = value.players;
  const game = value.game;
  if (
    typeof players.X !== 'string' || !players.X.trim() ||
    typeof players.O !== 'string' || !players.O.trim() ||
    players.X === players.O ||
    !Array.isArray(game.board) || game.board.length !== 9 ||
    !game.board.every((cell) => cell === null || cell === 'X' || cell === 'O') ||
    (game.nextPlayer !== 'X' && game.nextPlayer !== 'O') ||
    !['playing', 'won', 'draw'].includes(String(game.status)) ||
    !(game.winner === null || game.winner === 'X' || game.winner === 'O')
  ) return false;
  return true;
}

export function validateTicTacToeMove(
  state: TicTacToeMultiplayerState,
  action: TicTacToeMoveAction,
  senderId: PlayerId,
): boolean {
  return isTicTacToeMoveAction(action) &&
    state.players[state.game.nextPlayer] === senderId &&
    state.game.status === 'playing' &&
    state.game.board[action.index] === null;
}

export function reduceTicTacToeMultiplayerState(
  state: TicTacToeMultiplayerState,
  action: TicTacToeMoveAction,
  senderId: PlayerId,
): TicTacToeMultiplayerState {
  if (!validateTicTacToeMove(state, action, senderId)) return state;
  return { ...state, game: playMove(state.game, action.index) };
}
