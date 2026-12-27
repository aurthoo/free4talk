export interface PlayerStatus {
  readonly label: 'You' | 'Opponent';
  readonly mark: 'X' | 'O';
  readonly isActive: boolean;
}

export function getPlayerStatus(
  localMark: 'X' | 'O',
  nextPlayer: 'X' | 'O',
): readonly [PlayerStatus, PlayerStatus] {
  const opponentMark = localMark === 'X' ? 'O' : 'X';
  return [
    { label: 'You', mark: localMark, isActive: nextPlayer === localMark },
    { label: 'Opponent', mark: opponentMark, isActive: nextPlayer === opponentMark },
  ];
}
