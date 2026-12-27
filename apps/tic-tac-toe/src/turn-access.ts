export interface TurnAccess {
  multiplayerReady: boolean;
  localMark: 'X' | 'O' | null;
  nextPlayer: 'X' | 'O';
}

/**
 * A multiplayer board is interactive only during the local participant's turn.
 * Standalone preview remains locally playable.
 */
export function isLocalPlayerTurn({ multiplayerReady, localMark, nextPlayer }: TurnAccess): boolean {
  return !multiplayerReady || (localMark !== null && localMark === nextPlayer);
}
