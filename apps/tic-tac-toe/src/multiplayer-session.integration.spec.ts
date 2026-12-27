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
  const queue: Array<{ target: string; message: GameEnvelope }> = [];
  const createTransport = (playerId: string): GameTransport => ({
    sendReliable<T>(message: GameEnvelope<T>, recipients?: readonly string[]) {
      const targets = recipients ?? [...handlers.keys()].filter((id) => id !== playerId);
      for (const target of targets) queue.push({ target, message: message as GameEnvelope });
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

  return {
    createTransport,
    deliverAt(index: number) {
      const [next] = queue.splice(index, 1);
      if (next) handlers.get(next.target)?.(next.message);
    },
    flush() {
      while (queue.length > 0) this.deliverAt(0);
    },
  };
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
      network.flush();
      expect(guest.isSynchronized()).toBe(true);
      expect(guest.getSnapshot()).toEqual(owner.getSnapshot());

      guest.dispatch({ type: 'MOVE', index: 3 });
      network.flush();
      owner.dispatch({ type: 'MOVE', index: 1 });
      network.flush();
      guest.dispatch({ type: 'MOVE', index: 4 });
      network.flush();
      owner.dispatch({ type: 'MOVE', index: 2 });
      network.flush();

      const completed = owner.getSnapshot();
      expect(completed.state.game.status).toBe('won');
      expect(completed.state.game.winner).toBe('X');
      expect(guest.getSnapshot()).toEqual(completed);

      owner.dispatch({ type: 'REMATCH_REQUEST' });
      network.flush();
      expect(guest.getSnapshot().state.rematch).toEqual({
        status: 'pending',
        requestedBy: 'owner',
      });

      guest.dispatch({ type: 'REMATCH_ACCEPT' });
      network.flush();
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
      network.flush();
      const synchronized = guest.getSnapshot();

      guest.dispatch({ type: 'MOVE', index: 3 });
      expect(guest.getSnapshot()).toBe(synchronized);
      network.flush();
      expect(owner.getSnapshot().state.game.board[3]).toBe('O');
      expect(guest.getSnapshot()).toEqual(owner.getSnapshot());
    } finally {
      owner.dispose();
      guest.dispose();
    }
  });

  it('recovers to the latest OWNER snapshot and rejects delayed pre-reconnect traffic', () => {
    const network = createInMemoryNetwork();
    const snapshot: SessionSnapshot<TicTacToeMultiplayerState> = {
      sessionId: 'tic-tac-toe-reconnect-recovery',
      revision: 0,
      ownerId: 'owner',
      state: createTicTacToeMultiplayerState('owner', 'guest'),
    };
    const owner = createSession('owner', network.createTransport('owner'), snapshot);
    const guest = createSession('guest', network.createTransport('guest'), snapshot);

    try {
      owner.dispatch({ type: 'MOVE', index: 0 });
      network.flush();
      expect(guest.getSnapshot()).toEqual(owner.getSnapshot());

      // This action is sent before reconnect, but remains delayed in transit.
      guest.dispatch({ type: 'MOVE', index: 3 });
      expect(owner.getSnapshot().revision).toBe(1);

      // The OWNER advances while the guest is reconnecting. Hold its broadcast
      // so the guest must recover from the request/response snapshot instead.
      owner.dispatch({ type: 'MOVE', index: 1 });
      expect(owner.getSnapshot().revision).toBe(2);

      expect(guest.requestSnapshot()).toBe(true);
      // Queue order: delayed guest action, delayed OWNER broadcast, recovery request.
      network.deliverAt(2);
      // The OWNER responds with its latest authoritative snapshot.
      network.deliverAt(2);
      expect(guest.getSnapshot()).toEqual(owner.getSnapshot());
      expect(guest.isSynchronized()).toBe(true);

      // Old guest sequence 1 is now behind the recovery request sequence 2.
      network.deliverAt(0);
      // The delayed duplicate OWNER snapshot must not change the recovered state.
      network.flush();

      expect(owner.getSnapshot().revision).toBe(2);
      expect(guest.getSnapshot()).toEqual(owner.getSnapshot());
      expect(guest.getSnapshot().state.game.board).toEqual(['X', 'O', null, null, null, null, null, null, null]);
    } finally {
      owner.dispose();
      guest.dispose();
    }
  });

  it('rejects queued actions from a departed participant after a new room generation starts', () => {
    const network = createInMemoryNetwork();
    const oldSnapshot: SessionSnapshot<TicTacToeMultiplayerState> = {
      sessionId: 'tic-tac-toe-old-generation',
      revision: 0,
      ownerId: 'owner',
      state: createTicTacToeMultiplayerState('owner', 'guest-old'),
    };
    const oldOwner = createSession('owner', network.createTransport('owner'), oldSnapshot);
    const oldGuest = createSession('guest-old', network.createTransport('guest-old'), oldSnapshot);

    // The departing guest's action is queued but has not reached the OWNER.
    oldGuest.dispatch({ type: 'MOVE', index: 0 });
    oldGuest.dispose();
    oldOwner.dispose();

    const newSnapshot: SessionSnapshot<TicTacToeMultiplayerState> = {
      sessionId: 'tic-tac-toe-new-generation',
      revision: 0,
      ownerId: 'owner',
      state: createTicTacToeMultiplayerState('owner', 'guest-new'),
    };
    const newOwner = createSession('owner', network.createTransport('owner'), newSnapshot);
    const newGuest = createSession('guest-new', network.createTransport('guest-new'), newSnapshot);

    try {
      network.flush();
      expect(newOwner.getSnapshot()).toEqual(newSnapshot);
      expect(newGuest.getSnapshot()).toEqual(newSnapshot);

      // The OWNER opens the round; only then can the replacement GUEST move.
      newOwner.dispatch({ type: 'MOVE', index: 1 });
      network.flush();
      newGuest.dispatch({ type: 'MOVE', index: 0 });
      network.flush();
      expect(newOwner.getSnapshot().state.game.board[0]).toBe('O');
      expect(newGuest.getSnapshot()).toEqual(newOwner.getSnapshot());
    } finally {
      newOwner.dispose();
      newGuest.dispose();
    }
  });
});
