import type { GameMetadata } from '@free4talk/game-sdk';

export const gameCatalog: readonly GameMetadata[] = [
  {
    id: 'tic-tac-toe',
    name: 'Tic-Tac-Toe',
    description: 'A quick classic for two players.',
    version: '0.1.0',
    categories: ['board', 'strategy', 'casual'],
    capabilities: { singlePlayer: true, multiplayer: true, touch: true, offline: true },
  },
];
