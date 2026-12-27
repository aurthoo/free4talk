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
      bootstrapFailed: false,
      isSynchronizing: false,
      dispatch: vi.fn(),
      retrySynchronization: vi.fn(),
      retryBootstrap: vi.fn(),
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

  it('explains that an OWNER departure ends the current game session', () => {
    hookMocks.useHostSession.mockReturnValue({
      bridge: {},
      snapshot: {
        connected: true,
        ready: true,
        me: { id: 'guest-1', role: 'GUEST' },
        participants: [{ id: 'guest-1', role: 'GUEST' }],
        displayMode: 'NORMAL',
        isOwner: false,
      },
    });

    const markup = renderToString(createElement(App));
    expect(markup).toContain('This game session has ended');
    expect(markup).toContain('Start a new room to play again');
    expect(markup).not.toContain('Waiting for a new game host');
  });

  it('offers a retry when the room bootstrap handshake times out', () => {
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
      snapshot: null,
      isReady: false,
      isBootstrapping: false,
      bootstrapFailed: true,
      isSynchronizing: false,
      dispatch: vi.fn(),
      retrySynchronization: vi.fn(),
      retryBootstrap: vi.fn(),
      diagnostics: [],
      clearDiagnostics: vi.fn(),
    });

    const markup = renderToString(createElement(App));
    expect(markup).toContain('Could not establish a room session');
    expect(markup).toContain('Retry connection');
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
      bootstrapFailed: false,
      isSynchronizing: false,
      dispatch: vi.fn(),
      retrySynchronization: vi.fn(),
      retryBootstrap: vi.fn(),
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

  it('clears player turn claims when the multiplayer game has finished', () => {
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
          game: {
            board: ['X', 'X', 'X', 'O', 'O', null, null, null, null],
            nextPlayer: 'O',
            status: 'won',
            winner: 'X',
          },
          players: { X: 'owner-1', O: 'guest-1' },
        },
      },
      isReady: true,
      isBootstrapping: false,
      bootstrapFailed: false,
      isSynchronizing: false,
      dispatch: vi.fn(),
      retrySynchronization: vi.fn(),
      retryBootstrap: vi.fn(),
      diagnostics: [],
      clearDiagnostics: vi.fn(),
    });

    const markup = renderToString(createElement(App));
    // X won: neither card may claim the turn after the game ends.
    expect(markup).toContain('X wins');
    expect(markup).not.toContain('Your turn');
    expect(markup).not.toContain('aria-current="step"');
  });
});
