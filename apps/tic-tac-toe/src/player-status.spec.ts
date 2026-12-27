import { describe, expect, it } from 'vitest';
import { getPlayerStatus } from './player-status';

describe('getPlayerStatus', () => {
  it('shows the local X player as active when X owns the turn', () => {
    expect(getPlayerStatus('X', 'X', 'playing')).toEqual([
      { label: 'You', mark: 'X', isActive: true },
      { label: 'Opponent', mark: 'O', isActive: false },
    ]);
  });

  it('maps the guest to O and highlights the opponent while X is playing', () => {
    expect(getPlayerStatus('O', 'X', 'playing')).toEqual([
      { label: 'You', mark: 'O', isActive: false },
      { label: 'Opponent', mark: 'X', isActive: true },
    ]);
  });

  it('clears both turn claims after a win, from either local-mark perspective', () => {
    // A finished game still toggles nextPlayer; no card may claim the turn.
    expect(getPlayerStatus('X', 'O', 'won')).toEqual([
      { label: 'You', mark: 'X', isActive: false },
      { label: 'Opponent', mark: 'O', isActive: false },
    ]);
    expect(getPlayerStatus('O', 'X', 'won')).toEqual([
      { label: 'You', mark: 'O', isActive: false },
      { label: 'Opponent', mark: 'X', isActive: false },
    ]);
  });

  it('clears both turn claims after a draw, from either local-mark perspective', () => {
    expect(getPlayerStatus('X', 'O', 'draw')).toEqual([
      { label: 'You', mark: 'X', isActive: false },
      { label: 'Opponent', mark: 'O', isActive: false },
    ]);
    expect(getPlayerStatus('O', 'X', 'draw')).toEqual([
      { label: 'You', mark: 'O', isActive: false },
      { label: 'Opponent', mark: 'X', isActive: false },
    ]);
  });
});
