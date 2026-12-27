import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialState } from '@free4talk/tic-tac-toe';
import { App } from './App';

const hookMocks = vi.hoisted(() => ({
  useHostSession: vi.fn(),
  useMultiplayerSession: vi.fn(),
}));

vi.mock('./hooks/useFree4TalkHostSession', () => ({
  useFree4TalkHostSession: hookMocks.useHostSession,
}));

vi.mock('./hooks/useFree4TalkTicTacToeSession', () => ({
  useFree4TalkTicTacToeSession: hookMocks.useMultiplayerSession,
}));

describe('Tic-Tac-Toe application', () => {
  beforeEach(() => {
    hookMocks.useHostSession.mockReturnValue({
      bridge: {},
      snapshot: {
        connected: false,
        ready: false,
        me: null,
        participants: [],
        displayMode: null,
        isOwner: false,
      },
    });
    hookMocks.useMultiplayerSession.mockReturnValue({
      snapshot: null,
      isReady: false,
      isBootstrapping: false,
      isSynchronizing: false,
      dispatch: vi.fn(),
      retrySynchronization: vi.fn(),
      diagnostics: [],
      clearDiagnostics: vi.fn(),
    });
  });

  it('renders the game as a standalone application', () => {
    const markup = renderToString(createElement(App));
    expect(markup).toContain('Tic-Tac-Toe');
    expect(markup).toContain('Tic-Tac-Toe board');
    expect(markup).not.toContain('THE COLLECTION');
    expect(markup).not.toContain('external-app-client.html');
  });

  it('maps each real profile to its multiplayer mark', () => {
    hookMocks.useHostSession.mockReturnValue({
      bridge: {},
      snapshot: {
        connected: true,
        ready: true,
        me: { id: 'guest-1', role: 'GUEST' },
        participants: [
          { id: 'owner-1', role: 'OWNER' },
          { id: 'guest-1', role: 'GUEST' },
        ],
        displayMode: 'NORMAL',
        isOwner: false,
      },
    });
    hookMocks.useMultiplayerSession.mockReturnValue({
      snapshot: {
        state: {
          game: createInitialState(),
          players: { X: 'owner-1', O: 'guest-1' },
        },
      },
      isReady: true,
      isBootstrapping: false,
      isSynchronizing: false,
      dispatch: vi.fn(),
      retrySynchronization: vi.fn(),
      diagnostics: [],
      clearDiagnostics: vi.fn(),
    });

    const markup = renderToString(createElement(App));
    const guestProfile = markup.indexOf('id=guest-1');
    const guestMark = markup.indexOf('player-mark--o');
    const ownerProfile = markup.indexOf('id=owner-1');
    const ownerMark = markup.indexOf('player-mark--x');

    expect(guestProfile).toBeGreaterThanOrEqual(0);
    expect(guestProfile).toBeLessThan(guestMark);
    expect(guestMark).toBeLessThan(ownerProfile);
    expect(ownerProfile).toBeLessThan(ownerMark);
  });
});
