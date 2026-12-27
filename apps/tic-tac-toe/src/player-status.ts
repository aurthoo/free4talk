import type { TicTacToeState } from '@free4talk/tic-tac-toe';

export interface PlayerStatus {
  readonly label: 'You' | 'Opponent';
  readonly mark: 'X' | 'O';
  readonly isActive: boolean;
}

export function getPlayerStatus(
  localMark: 'X' | 'O',
  nextPlayer: 'X' | 'O',
  gameStatus: TicTacToeState['status'],
): readonly [PlayerStatus, PlayerStatus] {
  const opponentMark = localMark === 'X' ? 'O' : 'X';
  // A finished game still toggles nextPlayer; no card may claim the turn.
  const playing = gameStatus === 'playing';
  return [
    { label: 'You', mark: localMark, isActive: playing && nextPlayer === localMark },
    { label: 'Opponent', mark: opponentMark, isActive: playing && nextPlayer === opponentMark },
  ];
}
