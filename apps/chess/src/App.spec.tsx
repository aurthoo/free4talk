import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createChessMultiplayerState,
  reduceChessMultiplayerState,
} from '@free4talk/chess/multiplayer';
import { App } from './App';

const hookMocks = vi.hoisted(() => ({
  useHostSession: vi.fn(),
  useChessSession: vi.fn(),
}));

vi.mock('./hooks/useFree4TalkHostSession', () => ({
  useFree4TalkHostSession: hookMocks.useHostSession,
}));

vi.mock('./hooks/useFree4TalkChessSession', () => ({
  useFree4TalkChessSession: hookMocks.useChessSession,
}));

describe('Chess application', () => {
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
    hookMocks.useChessSession.mockReturnValue({
      assignment: null,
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

  function renderApp() {
    return renderToString(createElement(App));
  }

  it('renders three clock choices with five minutes selected', () => {
    const markup = renderApp();
    expect(markup).toContain('aria-label="3 minutes"');
    expect(markup).toContain('aria-label="5 minutes" aria-pressed="true"');
    expect(markup).toContain('aria-label="10 minutes"');
  });

  it('shows guest challenge acceptance before the match clock starts', () => {
    const state = reduceChessMultiplayerState(
      createChessMultiplayerState('owner-1', 'guest-1'),
      { type: 'CHALLENGE', timeControlMinutes: 5 },
      'owner-1',
      1_000,
    );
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
    hookMocks.useChessSession.mockReturnValue({
      assignment: {
        owner: { id: 'owner-1', role: 'OWNER' },
        guest: { id: 'guest-1', role: 'GUEST' },
        local: { id: 'guest-1', role: 'GUEST' },
      },
      snapshot: {
        sessionId: 'chess:owner-1:generation',
        revision: 1,
        ownerId: 'owner-1',
        state,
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

    const markup = renderApp();
    expect(markup).toContain('Chess challenge');
    expect(markup).toContain('Accept challenge');
    expect(markup).toContain('Decline');
    expect(markup).toMatch(/The OWNER challenged you to a .*5.*-minute game/);
    expect(markup).not.toContain('5:00');
  });

  it('shows room profiles and clocks after the GUEST accepts', () => {
    const challenged = reduceChessMultiplayerState(
      createChessMultiplayerState('owner-1', 'guest-1'),
      { type: 'CHALLENGE', timeControlMinutes: 5 },
      'owner-1',
      1_000,
    );
    const state = reduceChessMultiplayerState(
      challenged,
      { type: 'ACCEPT_CHALLENGE' },
      'guest-1',
      2_000,
    );
    hookMocks.useHostSession.mockReturnValue({
      bridge: {},
      snapshot: {
        connected: true,
        ready: true,
        me: { id: 'owner-1', role: 'OWNER' },
        participants: [
          { id: 'owner-1', role: 'OWNER' },
          { id: 'guest-1', role: 'GUEST' },
        ],
        displayMode: 'NORMAL',
        isOwner: true,
      },
    });
    hookMocks.useChessSession.mockReturnValue({
      assignment: {
        owner: { id: 'owner-1', role: 'OWNER' },
        guest: { id: 'guest-1', role: 'GUEST' },
        local: { id: 'owner-1', role: 'OWNER' },
      },
      snapshot: {
        sessionId: 'chess:owner-1:generation',
        revision: 2,
        ownerId: 'owner-1',
        state,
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

    const markup = renderApp();
    expect(markup).toContain('external-app-client.html?type=avatar&amp;id=owner-1');
    expect(markup).toContain('external-app-client.html?type=name&amp;id=guest-1');
    expect(markup).toContain('5:00');
    expect(markup).toContain('White to move');
  });
});
