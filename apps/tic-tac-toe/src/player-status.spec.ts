import { describe, expect, it } from 'vitest';
import { getPlayerStatus } from './player-status';

describe('getPlayerStatus', () => {
  it('shows the local X player as active when X owns the turn', () => {
    expect(getPlayerStatus('X', 'X')).toEqual([
      { label: 'You', mark: 'X', isActive: true },
      { label: 'Opponent', mark: 'O', isActive: false },
    ]);
  });

  it('maps the guest to O and highlights the opponent while X is playing', () => {
    expect(getPlayerStatus('O', 'X')).toEqual([
      { label: 'You', mark: 'O', isActive: false },
      { label: 'Opponent', mark: 'X', isActive: true },
    ]);
  });
});
