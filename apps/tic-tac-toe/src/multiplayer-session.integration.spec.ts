import { describe, expect, it } from 'vitest';
import {
  createAuthoritativeSession,
  type GameEnvelope,
  type GameTransport,
  type SessionSnapshot,
} from '@free4talk/multiplayer';
import {
  createTicTacToeMultiplayerState,
  isTicTacToeMultiplayerAction,
  isTicTacToeMultiplayerState,
  reduceTicTacToeMultiplayerState,
  validateTicTacToeMove,
  type TicTacToeMultiplayerAction,
  type TicTacToeMultiplayerState,
} from '@free4talk/tic-tac-toe/multiplayer';

function createInMemoryNetwork() {
  const handlers = new Map<string, (message: GameEnvelope) => void>();
  const createTransport = (playerId: string): GameTransport => ({
    sendReliable<T>(message: GameEnvelope<T>, recipients?: readonly string[]) {
      const targets = recipients ?? [...handlers.keys()].filter((id) => id !== playerId);
      for (const target of targets) handlers.get(target)?.(message as GameEnvelope);
      return true;
    },
    sendEphemeral() {
      return true;
    },
    subscribe(handler) {
      handlers.set(playerId, handler);
      return () => {
        if (handlers.get(playerId) === handler) handlers.delete(playerId);
      };
    },
  });

  return { createTransport };
}

function createSession(
  playerId: string,
  transport: GameTransport,
  initialSnapshot: SessionSnapshot<TicTacToeMultiplayerState>,
) {
  return createAuthoritativeSession<TicTacToeMultiplayerState, TicTacToeMultiplayerAction>({
    initialSnapshot,
    localPlayerId: playerId,
    transport,
    isAction: isTicTacToeMultiplayerAction,
    isState: isTicTacToeMultiplayerState,
    validateAction: validateTicTacToeMove,
    reduce: reduceTicTacToeMultiplayerState,
  });
}

describe('Tic-Tac-Toe multiplayer session integration', () => {
  it('replicates alternating OWNER/GUEST moves and an accepted rematch', () => {
    const network = createInMemoryNetwork();
    const ownerSnapshot: SessionSnapshot<TicTacToeMultiplayerState> = {
      sessionId: 'tic-tac-toe-integration',
      revision: 0,
      ownerId: 'owner',
      state: createTicTacToeMultiplayerState('owner', 'guest'),
    };
    const owner = createSession('owner', network.createTransport('owner'), ownerSnapshot);
    const guest = createSession('guest', network.createTransport('guest'), ownerSnapshot);

    try {
      expect(guest.isSynchronized()).toBe(false);

      // The first authoritative snapshot establishes the guest's baseline.
      owner.dispatch({ type: 'MOVE', index: 0 });
      expect(guest.isSynchronized()).toBe(true);
      expect(guest.getSnapshot()).toEqual(owner.getSnapshot());

      guest.dispatch({ type: 'MOVE', index: 3 });
      owner.dispatch({ type: 'MOVE', index: 1 });
      guest.dispatch({ type: 'MOVE', index: 4 });
      owner.dispatch({ type: 'MOVE', index: 2 });

      const completed = owner.getSnapshot();
      expect(completed.state.game.status).toBe('won');
      expect(completed.state.game.winner).toBe('X');
      expect(guest.getSnapshot()).toEqual(completed);

      owner.dispatch({ type: 'REMATCH_REQUEST' });
      expect(guest.getSnapshot().state.rematch).toEqual({
        status: 'pending',
        requestedBy: 'owner',
      });

      guest.dispatch({ type: 'REMATCH_ACCEPT' });
      const rematch = owner.getSnapshot();
      expect(rematch.state.round).toBe(2);
      expect(rematch.state.game.board).toEqual(Array(9).fill(null));
      expect(rematch.state.game.status).toBe('playing');
      expect(rematch.state.rematch).toEqual({ status: 'none', requestedBy: null });
      expect(guest.getSnapshot()).toEqual(rematch);
    } finally {
      owner.dispose();
      guest.dispose();
    }
  });

  it('keeps guest state unchanged until the OWNER accepts and broadcasts its action', () => {
    const network = createInMemoryNetwork();
    const snapshot: SessionSnapshot<TicTacToeMultiplayerState> = {
      sessionId: 'tic-tac-toe-authority',
      revision: 0,
      ownerId: 'owner',
      state: createTicTacToeMultiplayerState('owner', 'guest'),
    };
    const owner = createSession('owner', network.createTransport('owner'), snapshot);
    const guest = createSession('guest', network.createTransport('guest'), snapshot);

    try {
      owner.dispatch({ type: 'MOVE', index: 0 });
      const synchronized = guest.getSnapshot();

      guest.dispatch({ type: 'MOVE', index: 3 });
      expect(guest.getSnapshot()).toBe(synchronized);
      expect(owner.getSnapshot().state.game.board[3]).toBe('O');
      expect(guest.getSnapshot()).toEqual(owner.getSnapshot());
    } finally {
      owner.dispose();
      guest.dispose();
    }
  });
});
