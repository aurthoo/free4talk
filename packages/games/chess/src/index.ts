import { Chess, DEFAULT_POSITION, SQUARES, validateFen, type Color, type Square } from 'chess.js';

export type ChessColor = Color;
export type ChessSquare = Square;
export type ChessPromotion = 'q' | 'r' | 'b' | 'n';

export interface ChessMove {
  readonly from: ChessSquare;
  readonly to: ChessSquare;
  readonly promotion?: ChessPromotion;
}

export type ChessStatus = 'playing' | 'checkmate' | 'draw';

export interface ChessState {
  readonly initialFen: string;
  readonly moves: readonly ChessMove[];
  readonly fen: string;
  readonly turn: ChessColor;
  readonly status: ChessStatus;
  readonly winner: ChessColor | null;
  readonly lastMove: ChessMove | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isChessMove(value: unknown): value is ChessMove {
  return isRecord(value) &&
    SQUARES.includes(value.from as ChessSquare) &&
    SQUARES.includes(value.to as ChessSquare) &&
    (value.promotion === undefined ||
      value.promotion === 'q' ||
      value.promotion === 'r' ||
      value.promotion === 'b' ||
      value.promotion === 'n');
}

function sameMove(left: ChessMove | null, right: ChessMove | null): boolean {
  return left?.from === right?.from &&
    left?.to === right?.to &&
    left?.promotion === right?.promotion;
}

function isChessPromotion(value: string): value is ChessPromotion {
  return value === 'q' || value === 'r' || value === 'b' || value === 'n';
}

function toChessMove(move: { from: ChessSquare; to: ChessSquare; promotion?: string }): ChessMove {
  if (move.promotion === undefined) return { from: move.from, to: move.to };
  if (!isChessPromotion(move.promotion)) throw new Error('Chess engine returned an invalid promotion.');
  return { from: move.from, to: move.to, promotion: move.promotion };
}

function stateFromEngine(initialFen: string, engine: Chess): ChessState {
  const history = engine.history({ verbose: true }).map(toChessMove);
  const status: ChessStatus = engine.isCheckmate()
    ? 'checkmate'
    : engine.isDraw()
      ? 'draw'
      : 'playing';

  return {
    initialFen,
    moves: history,
    fen: engine.fen(),
    turn: engine.turn(),
    status,
    winner: status === 'checkmate' ? (engine.turn() === 'w' ? 'b' : 'w') : null,
    lastMove: history.at(-1) ?? null,
  };
}

function createEngine(initialFen: string, moves: readonly ChessMove[]): Chess {
  const validation = validateFen(initialFen);
  if (!validation.ok) {
    throw new Error(`Invalid starting FEN: ${validation.error ?? 'unknown error'}`);
  }

  const engine = new Chess(initialFen);
  for (const move of moves) {
    const isLegal = engine.moves({ verbose: true }).some((candidate) =>
      candidate.from === move.from &&
      candidate.to === move.to &&
      candidate.promotion === move.promotion,
    );
    if (!isLegal) throw new Error('Chess move history contains an illegal move.');
    engine.move(move);
  }
  return engine;
}

export function createInitialChessState(): ChessState {
  return createChessStateFromFen(DEFAULT_POSITION);
}

export function createChessStateFromFen(fen: string): ChessState {
  const validation = validateFen(fen);
  if (!validation.ok) {
    throw new Error(`Invalid starting FEN: ${validation.error ?? 'unknown error'}`);
  }
  return stateFromEngine(fen, new Chess(fen));
}

export function getLegalChessMoves(
  state: ChessState,
  from?: ChessSquare,
): readonly ChessMove[] {
  if (!isChessState(state)) throw new Error('Invalid chess state.');
  const engine = createEngine(state.initialFen, state.moves);
  return engine.moves({ verbose: true, ...(from ? { square: from } : {}) }).map(toChessMove);
}

export function playChessMove(state: ChessState, move: ChessMove): ChessState {
  if (!isChessState(state)) throw new Error('Invalid chess state.');
  const engine = createEngine(state.initialFen, state.moves);
  const isLegal = engine.moves({ verbose: true }).some((candidate) =>
    candidate.from === move.from &&
    candidate.to === move.to &&
    candidate.promotion === move.promotion,
  );
  if (!isLegal) return state;

  engine.move(move);
  return stateFromEngine(state.initialFen, engine);
}

export function isChessState(value: unknown): value is ChessState {
  if (!isRecord(value) ||
    typeof value.initialFen !== 'string' ||
    typeof value.fen !== 'string' ||
    !Array.isArray(value.moves) ||
    !value.moves.every(isChessMove) ||
    (value.turn !== 'w' && value.turn !== 'b') ||
    (value.status !== 'playing' && value.status !== 'checkmate' && value.status !== 'draw') ||
    !(value.winner === null || value.winner === 'w' || value.winner === 'b') ||
    !(value.lastMove === null || isChessMove(value.lastMove))) return false;

  const initialFenValidation = validateFen(value.initialFen);
  const currentFenValidation = validateFen(value.fen);
  if (!initialFenValidation.ok || !currentFenValidation.ok) return false;

  const engine = createEngine(value.initialFen, value.moves);
  const expected = stateFromEngine(value.initialFen, engine);
  return expected.fen === value.fen &&
    expected.turn === value.turn &&
    expected.status === value.status &&
    expected.winner === value.winner &&
    sameMove(expected.lastMove, value.lastMove);
}
