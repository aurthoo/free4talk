import { DEFAULT_POSITION, SQUARES } from 'chess.js';
import type { PlayerId } from '@free4talk/game-sdk';
import {
  createInitialChessState,
  getLegalChessMoves,
  isChessState,
  playChessMove,
  type ChessColor,
  type ChessMove,
  type ChessState,
} from './index';

export type ChessTimeControl = 3 | 5 | 10;
export type ChessMatchPhase = 'lobby' | 'challenge-pending' | 'playing' | 'finished';
export type ChessResultReason = 'checkmate' | 'draw' | 'timeout' | 'resignation' | 'agreement';

export interface ChessGameResult {
  readonly winner: ChessColor | null;
  readonly reason: ChessResultReason | null;
}

export interface ChessMultiplayerState {
  readonly ownerId: PlayerId;
  readonly guestId: PlayerId;
  readonly phase: ChessMatchPhase;
  readonly game: ChessState;
  readonly timeControlMinutes: ChessTimeControl | null;
  readonly challengeExpiresAtMs: number | null;
  readonly whiteMs: number;
  readonly blackMs: number;
  readonly turnStartedAtMs: number | null;
  readonly drawOfferBy: PlayerId | null;
  readonly result: ChessGameResult;
}

export type ChessMultiplayerAction =
  | { readonly type: 'CHALLENGE'; readonly timeControlMinutes: ChessTimeControl }
  | { readonly type: 'ACCEPT_CHALLENGE' }
  | { readonly type: 'DECLINE_CHALLENGE' }
  | { readonly type: 'CANCEL_CHALLENGE' }
  | { readonly type: 'EXPIRE_CHALLENGE' }
  | { readonly type: 'MOVE'; readonly move: ChessMove }
  | { readonly type: 'CLOCK_EXPIRED' }
  | { readonly type: 'OFFER_DRAW' }
  | { readonly type: 'ACCEPT_DRAW' }
  | { readonly type: 'DECLINE_DRAW' }
  | { readonly type: 'RESIGN' };

const challengeDurationMs = 60_000;
const millisecondsPerMinute = 60_000;
const noResult: ChessGameResult = { winner: null, reason: null };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

function isTimeControl(value: unknown): value is ChessTimeControl {
  return value === 3 || value === 5 || value === 10;
}

function isChessMove(value: unknown): value is ChessMove {
  return isRecord(value) &&
    SQUARES.includes(value.from as (typeof SQUARES)[number]) &&
    SQUARES.includes(value.to as (typeof SQUARES)[number]) &&
    (value.promotion === undefined ||
      value.promotion === 'q' ||
      value.promotion === 'r' ||
      value.promotion === 'b' ||
      value.promotion === 'n') &&
    hasOnlyKeys(value, ['from', 'to', 'promotion']);
}

function isChessResultReason(value: unknown): value is ChessResultReason {
  return value === 'checkmate' ||
    value === 'draw' ||
    value === 'timeout' ||
    value === 'resignation' ||
    value === 'agreement';
}

function isChessGameResult(value: unknown): value is ChessGameResult {
  return isRecord(value) &&
    (value.winner === null || value.winner === 'w' || value.winner === 'b') &&
    (value.reason === null || isChessResultReason(value.reason)) &&
    hasOnlyKeys(value, ['winner', 'reason']);
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function initialGame(game: ChessState): boolean {
  return game.initialFen === DEFAULT_POSITION &&
    game.fen === DEFAULT_POSITION &&
    game.moves.length === 0 &&
    game.status === 'playing' &&
    game.winner === null &&
    game.lastMove === null;
}

export function isChessMultiplayerParticipant(
  state: ChessMultiplayerState,
  senderId: PlayerId,
): boolean {
  return senderId === state.ownerId || senderId === state.guestId;
}

function activeColor(state: ChessMultiplayerState): ChessColor {
  return state.game.turn;
}

function activeRemainingMs(state: ChessMultiplayerState, nowMs: number): number {
  if (state.turnStartedAtMs === null) return 0;
  const remainingMs = state.game.turn === 'w' ? state.whiteMs : state.blackMs;
  return Math.max(0, remainingMs - Math.max(0, nowMs - state.turnStartedAtMs));
}

function playerColor(state: ChessMultiplayerState, playerId: PlayerId): ChessColor | null {
  if (playerId === state.ownerId) return 'w';
  if (playerId === state.guestId) return 'b';
  return null;
}

function resetToLobby(state: ChessMultiplayerState): ChessMultiplayerState {
  return {
    ...state,
    phase: 'lobby',
    game: createInitialChessState(),
    timeControlMinutes: null,
    challengeExpiresAtMs: null,
    whiteMs: 0,
    blackMs: 0,
    turnStartedAtMs: null,
    drawOfferBy: null,
    result: noResult,
  };
}

function settleClock(
  state: ChessMultiplayerState,
  nowMs: number,
): Pick<ChessMultiplayerState, 'whiteMs' | 'blackMs'> {
  const elapsed = Math.max(0, nowMs - (state.turnStartedAtMs ?? nowMs));
  return state.game.turn === 'w'
    ? { whiteMs: Math.max(0, state.whiteMs - elapsed), blackMs: state.blackMs }
    : { whiteMs: state.whiteMs, blackMs: Math.max(0, state.blackMs - elapsed) };
}

function finish(
  state: ChessMultiplayerState,
  result: ChessGameResult,
  clock?: Pick<ChessMultiplayerState, 'whiteMs' | 'blackMs'>,
): ChessMultiplayerState {
  return {
    ...state,
    phase: 'finished',
    whiteMs: clock?.whiteMs ?? state.whiteMs,
    blackMs: clock?.blackMs ?? state.blackMs,
    turnStartedAtMs: null,
    drawOfferBy: null,
    result,
  };
}

export function createChessMultiplayerState(
  ownerId: PlayerId,
  guestId: PlayerId,
): ChessMultiplayerState {
  if (!ownerId.trim() || !guestId.trim() || ownerId === guestId) {
    throw new Error('Chess requires two distinct participant IDs.');
  }

  return {
    ownerId,
    guestId,
    phase: 'lobby',
    game: createInitialChessState(),
    timeControlMinutes: null,
    challengeExpiresAtMs: null,
    whiteMs: 0,
    blackMs: 0,
    turnStartedAtMs: null,
    drawOfferBy: null,
    result: noResult,
  };
}

export function isChessMultiplayerAction(value: unknown): value is ChessMultiplayerAction {
  if (!isRecord(value) || typeof value.type !== 'string') return false;

  if (value.type === 'CHALLENGE') {
    return hasOnlyKeys(value, ['type', 'timeControlMinutes']) &&
      isTimeControl(value.timeControlMinutes);
  }
  if (value.type === 'MOVE') {
    return hasOnlyKeys(value, ['type', 'move']) && isChessMove(value.move);
  }
  return [
    'ACCEPT_CHALLENGE',
    'DECLINE_CHALLENGE',
    'CANCEL_CHALLENGE',
    'EXPIRE_CHALLENGE',
    'CLOCK_EXPIRED',
    'OFFER_DRAW',
    'ACCEPT_DRAW',
    'DECLINE_DRAW',
    'RESIGN',
  ].includes(value.type) && hasOnlyKeys(value, ['type']);
}

export function isChessMultiplayerState(value: unknown): value is ChessMultiplayerState {
  if (!isRecord(value) ||
    typeof value.ownerId !== 'string' ||
    !value.ownerId.trim() ||
    typeof value.guestId !== 'string' ||
    !value.guestId.trim() ||
    value.ownerId === value.guestId ||
    (value.phase !== 'lobby' &&
      value.phase !== 'challenge-pending' &&
      value.phase !== 'playing' &&
      value.phase !== 'finished') ||
    !isChessState(value.game) ||
    value.game.initialFen !== DEFAULT_POSITION ||
    !(value.timeControlMinutes === null || isTimeControl(value.timeControlMinutes)) ||
    !(value.challengeExpiresAtMs === null || Number.isFinite(value.challengeExpiresAtMs)) ||
    !isFiniteNonNegative(value.whiteMs) ||
    !isFiniteNonNegative(value.blackMs) ||
    !(value.turnStartedAtMs === null || Number.isFinite(value.turnStartedAtMs)) ||
    !(value.drawOfferBy === null ||
      value.drawOfferBy === value.ownerId ||
      value.drawOfferBy === value.guestId) ||
    !isChessGameResult(value.result)) return false;

  const maximumClock = (value.timeControlMinutes ?? 0) * millisecondsPerMinute;
  if (value.whiteMs > maximumClock || value.blackMs > maximumClock) return false;
  const game = value.game;
  const result = value.result;

  if (value.phase === 'lobby') {
    return initialGame(game) &&
      value.timeControlMinutes === null &&
      value.challengeExpiresAtMs === null &&
      value.whiteMs === 0 &&
      value.blackMs === 0 &&
      value.turnStartedAtMs === null &&
      value.drawOfferBy === null &&
      result.reason === null &&
      result.winner === null;
  }

  if (value.phase === 'challenge-pending') {
    return initialGame(game) &&
      value.timeControlMinutes !== null &&
      value.challengeExpiresAtMs !== null &&
      value.whiteMs === maximumClock &&
      value.blackMs === maximumClock &&
      value.turnStartedAtMs === null &&
      value.drawOfferBy === null &&
      result.reason === null &&
      result.winner === null;
  }

  if (value.phase === 'playing') {
    return game.status === 'playing' &&
      value.timeControlMinutes !== null &&
      value.challengeExpiresAtMs === null &&
      value.turnStartedAtMs !== null &&
      value.drawOfferBy !== undefined &&
      result.reason === null &&
      result.winner === null;
  }

  if (value.timeControlMinutes === null ||
    value.challengeExpiresAtMs !== null ||
    value.turnStartedAtMs !== null ||
    value.drawOfferBy !== null ||
    result.reason === null) return false;

  if (result.reason === 'checkmate') {
    return game.status === 'checkmate' && result.winner === game.winner;
  }
  if (result.reason === 'draw') {
    return game.status === 'draw' && result.winner === null;
  }
  return game.status === 'playing' &&
    ((result.reason === 'agreement' && result.winner === null) ||
      ((result.reason === 'timeout' || result.reason === 'resignation') && result.winner !== null));
}

export function validateChessMultiplayerAction(
  state: ChessMultiplayerState,
  action: ChessMultiplayerAction,
  senderId: PlayerId,
  nowMs: number,
): boolean {
  if (!isChessMultiplayerState(state) ||
    !isChessMultiplayerAction(action) ||
    !isChessMultiplayerParticipant(state, senderId) ||
    !Number.isFinite(nowMs)) return false;

  switch (action.type) {
    case 'CHALLENGE':
      return senderId === state.ownerId &&
        (state.phase === 'lobby' || state.phase === 'finished');
    case 'ACCEPT_CHALLENGE':
    case 'DECLINE_CHALLENGE':
      return senderId === state.guestId &&
        state.phase === 'challenge-pending' &&
        state.challengeExpiresAtMs !== null &&
        nowMs < state.challengeExpiresAtMs;
    case 'CANCEL_CHALLENGE':
      return senderId === state.ownerId &&
        state.phase === 'challenge-pending' &&
        state.challengeExpiresAtMs !== null &&
        nowMs < state.challengeExpiresAtMs;
    case 'EXPIRE_CHALLENGE':
      return senderId === state.ownerId &&
        state.phase === 'challenge-pending' &&
        state.challengeExpiresAtMs !== null &&
        nowMs >= state.challengeExpiresAtMs;
    case 'MOVE': {
      if (state.phase !== 'playing' ||
        playerColor(state, senderId) !== activeColor(state) ||
        activeRemainingMs(state, nowMs) <= 0) return false;
      return getLegalChessMoves(state.game, action.move.from).some((move) =>
        move.from === action.move.from &&
        move.to === action.move.to &&
        move.promotion === action.move.promotion,
      );
    }
    case 'CLOCK_EXPIRED':
      return senderId === state.ownerId &&
        state.phase === 'playing' &&
        activeRemainingMs(state, nowMs) <= 0;
    case 'OFFER_DRAW':
      return state.phase === 'playing' && state.drawOfferBy === null;
    case 'ACCEPT_DRAW':
    case 'DECLINE_DRAW':
      return state.phase === 'playing' &&
        state.drawOfferBy !== null &&
        state.drawOfferBy !== senderId;
    case 'RESIGN':
      return state.phase === 'playing';
  }
}

export function reduceChessMultiplayerState(
  state: ChessMultiplayerState,
  action: ChessMultiplayerAction,
  senderId: PlayerId,
  nowMs: number,
): ChessMultiplayerState {
  if (!validateChessMultiplayerAction(state, action, senderId, nowMs)) return state;

  switch (action.type) {
    case 'CHALLENGE': {
      const clockMs = action.timeControlMinutes * millisecondsPerMinute;
      return {
        ...state,
        phase: 'challenge-pending',
        game: createInitialChessState(),
        timeControlMinutes: action.timeControlMinutes,
        challengeExpiresAtMs: nowMs + challengeDurationMs,
        whiteMs: clockMs,
        blackMs: clockMs,
        turnStartedAtMs: null,
        drawOfferBy: null,
        result: noResult,
      };
    }
    case 'ACCEPT_CHALLENGE':
      return {
        ...state,
        phase: 'playing',
        challengeExpiresAtMs: null,
        turnStartedAtMs: nowMs,
      };
    case 'DECLINE_CHALLENGE':
    case 'CANCEL_CHALLENGE':
    case 'EXPIRE_CHALLENGE':
      return resetToLobby(state);
    case 'MOVE': {
      const clock = settleClock(state, nowMs);
      const game = playChessMove(state.game, action.move);
      if (game.status === 'checkmate') {
        return finish({ ...state, game }, { winner: game.winner, reason: 'checkmate' }, clock);
      }
      if (game.status === 'draw') {
        return finish({ ...state, game }, { winner: null, reason: 'draw' }, clock);
      }
      return {
        ...state,
        game,
        ...clock,
        turnStartedAtMs: nowMs,
        drawOfferBy: null,
      };
    }
    case 'CLOCK_EXPIRED': {
      const clock = settleClock(state, nowMs);
      const winner = state.game.turn === 'w' ? 'b' : 'w';
      const stoppedClock = state.game.turn === 'w'
        ? { ...clock, whiteMs: 0 }
        : { ...clock, blackMs: 0 };
      return finish(
        { ...state, ...clock },
        { winner, reason: 'timeout' },
        stoppedClock,
      );
    }
    case 'OFFER_DRAW':
      return { ...state, drawOfferBy: senderId };
    case 'ACCEPT_DRAW':
      return finish(state, { winner: null, reason: 'agreement' }, settleClock(state, nowMs));
    case 'DECLINE_DRAW':
      return { ...state, drawOfferBy: null };
    case 'RESIGN': {
      const color = playerColor(state, senderId);
      const winner = color === 'w' ? 'b' : 'w';
      return finish(state, { winner, reason: 'resignation' }, settleClock(state, nowMs));
    }
  }
}
