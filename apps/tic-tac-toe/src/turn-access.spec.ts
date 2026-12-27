import { describe, expect, it } from 'vitest';
import { isLocalPlayerTurn } from './turn-access';

describe('isLocalPlayerTurn', () => {
  it('allows standalone play', () => {
    expect(isLocalPlayerTurn({ multiplayerReady: false, localMark: null, nextPlayer: 'X' })).toBe(true);
  });

  it('allows the assigned player when their mark is next', () => {
    expect(isLocalPlayerTurn({ multiplayerReady: true, localMark: 'O', nextPlayer: 'O' })).toBe(true);
  });

  it('blocks the assigned player while the opponent owns the turn', () => {
    expect(isLocalPlayerTurn({ multiplayerReady: true, localMark: 'X', nextPlayer: 'O' })).toBe(false);
  });

  it('fails closed when a multiplayer assignment is unavailable', () => {
    expect(isLocalPlayerTurn({ multiplayerReady: true, localMark: null, nextPlayer: 'X' })).toBe(false);
  });
});
