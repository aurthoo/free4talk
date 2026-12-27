import { useMemo, useState } from 'react';
import { getLegalChessMoves, type ChessColor, type ChessMove, type ChessSquare, type ChessState } from '@free4talk/chess';

interface ChessBoardProps {
  readonly state: ChessState;
  readonly orientation: ChessColor;
  readonly canMove: boolean;
  readonly onMove: (move: ChessMove) => void;
}

type PieceType = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';
interface BoardPiece {
  readonly color: ChessColor;
  readonly type: PieceType;
  readonly glyph: string;
}

const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const pieceTypes: Record<string, PieceType> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};
const glyphs: Record<ChessColor, Record<PieceType, string>> = {
  w: { pawn: '♙', knight: '♘', bishop: '♗', rook: '♖', queen: '♕', king: '♔' },
  b: { pawn: '♟', knight: '♞', bishop: '♝', rook: '♜', queen: '♛', king: '♚' },
};
const promotionNames = {
  q: 'Queen',
  r: 'Rook',
  b: 'Bishop',
  n: 'Knight',
} as const;

function readPieces(fen: string): Map<ChessSquare, BoardPiece> {
  const placement = fen.split(' ')[0];
  const rows = placement?.split('/') ?? [];
  const pieces = new Map<ChessSquare, BoardPiece>();

  rows.forEach((row, rowIndex) => {
    let fileIndex = 0;
    for (const token of row ?? '') {
      const emptySquares = Number(token);
      if (Number.isInteger(emptySquares) && emptySquares > 0) {
        fileIndex += emptySquares;
        continue;
      }
      const type = pieceTypes[token.toLowerCase()];
      const file = files[fileIndex];
      if (!type || !file) continue;
      const color: ChessColor = token === token.toUpperCase() ? 'w' : 'b';
      const square = `${file}${8 - rowIndex}` as ChessSquare;
      pieces.set(square, { color, type, glyph: glyphs[color][type] });
      fileIndex += 1;
    }
  });
  return pieces;
}

function squareOrder(orientation: ChessColor): ChessSquare[] {
  const orderedFiles = orientation === 'w' ? files : [...files].reverse();
  const ranks = orientation === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
  return ranks.flatMap((rank) =>
    orderedFiles.map((file) => `${file}${rank}` as ChessSquare),
  );
}

export function ChessBoard({ state, orientation, canMove, onMove }: ChessBoardProps) {
  const [selectedSquare, setSelectedSquare] = useState<ChessSquare | null>(null);
  const [promotionChoices, setPromotionChoices] = useState<readonly ChessMove[] | null>(null);
  const pieces = useMemo(() => readPieces(state.fen), [state.fen]);
  const legalMoves = useMemo(
    () => canMove && state.status === 'playing' ? getLegalChessMoves(state) : [],
    [canMove, state],
  );
  const selectedMoves = selectedSquare
    ? legalMoves.filter((move) => move.from === selectedSquare)
    : [];
  const legalTargets = new Set(selectedMoves.map((move) => move.to));
  const turnLabel = state.turn === 'w' ? 'White to move' : 'Black to move';

  const handleSquare = (square: ChessSquare) => {
    if (!canMove || state.status !== 'playing') return;
    const piece = pieces.get(square);
    if (selectedSquare) {
      const moves = selectedMoves.filter((move) => move.to === square);
      if (moves.length === 1) {
        onMove(moves[0]!);
        setSelectedSquare(null);
        return;
      }
      if (moves.length > 1) {
        setPromotionChoices(moves);
        return;
      }
    }
    setPromotionChoices(null);
    setSelectedSquare(piece?.color === state.turn ? square : null);
  };

  const choosePromotion = (move: ChessMove) => {
    onMove(move);
    setPromotionChoices(null);
    setSelectedSquare(null);
  };

  return (
    <div className="board-wrap">
      <div className="board-frame">
        <div className={`chess-board chess-board--${orientation}`} role="group" aria-label="Chess board">
          {squareOrder(orientation).map((square) => {
            const piece = pieces.get(square);
            const isLight = (files.indexOf(square[0] as (typeof files)[number]) +
              Number(square[1])) % 2 === 1;
            const classes = [
              'board-square',
              isLight ? 'board-square--light' : 'board-square--dark',
              selectedSquare === square ? 'board-square--selected' : '',
              legalTargets.has(square) ? 'board-square--target' : '',
              piece ? `board-square--${piece.color}` : '',
            ].filter(Boolean).join(' ');
            const name = piece ? `${piece.color === 'w' ? 'white' : 'black'} ${piece.type}` : 'empty';
            return (
              <button
                key={square}
                className={classes}
                type="button"
                aria-label={`${square}, ${name}${legalTargets.has(square) ? ', legal move' : ''}`}
                aria-pressed={selectedSquare === square}
                disabled={!canMove ||
                  state.status !== 'playing' ||
                  Boolean(piece && piece.color !== state.turn && !legalTargets.has(square))}
                onClick={() => handleSquare(square)}
              >
                {piece && <span className="chess-piece" aria-hidden="true">{piece.glyph}</span>}
                {square[1] === (orientation === 'w' ? '1' : '8') && (
                  <span className="square-coordinate square-coordinate--file" aria-hidden="true">
                    {square[0]}
                  </span>
                )}
                {square[0] === (orientation === 'w' ? 'a' : 'h') && (
                  <span className="square-coordinate square-coordinate--rank" aria-hidden="true">
                    {square[1]}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <p className="board-turn" aria-live="polite">{turnLabel}</p>
      {promotionChoices && (
        <div className="promotion-choices" role="group" aria-label="Choose promotion piece">
          {promotionChoices.map((move) => (
            <button
              key={move.promotion}
              type="button"
              onClick={() => choosePromotion(move)}
            >
              {promotionNames[move.promotion!]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
