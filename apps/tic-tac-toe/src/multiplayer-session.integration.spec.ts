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
  isTicTacToeParticipant,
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
      return next;
    },
    replay(delivery: { target: string; message: GameEnvelope }) {
      handlers.get(delivery.target)?.(delivery.message);
    },
    get queuedCount() {
      return queue.length;
    },
    duplicateAt(index: number) {
      const [next] = queue.splice(index, 1);
      if (!next) return;
      const handler = handlers.get(next.target);
      handler?.(next.message);
      handler?.(next.message);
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
    isAuthorizedParticipant: isTicTacToeParticipant,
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

  it('applies duplicate rematch request and acceptance deliveries only once', () => {
    const network = createInMemoryNetwork();
    const snapshot: SessionSnapshot<TicTacToeMultiplayerState> = {
      sessionId: 'tic-tac-toe-rematch-duplicates',
      revision: 0,
      ownerId: 'owner',
      state: createTicTacToeMultiplayerState('owner', 'guest'),
    };
    const owner = createSession('owner', network.createTransport('owner'), snapshot);
    const guest = createSession('guest', network.createTransport('guest'), snapshot);

    try {
      owner.dispatch({ type: 'MOVE', index: 0 });
      network.flush();
      guest.dispatch({ type: 'MOVE', index: 3 });
      network.flush();
      owner.dispatch({ type: 'MOVE', index: 1 });
      network.flush();
      guest.dispatch({ type: 'MOVE', index: 4 });
      network.flush();
      owner.dispatch({ type: 'MOVE', index: 2 });
      network.flush();

      owner.dispatch({ type: 'REMATCH_REQUEST' });
      network.duplicateAt(0);
      const pending = owner.getSnapshot();
      expect(guest.getSnapshot()).toEqual(pending);
      expect(guest.getSnapshot().state.rematch).toEqual({
        status: 'pending',
        requestedBy: 'owner',
      });

      guest.dispatch({ type: 'REMATCH_ACCEPT' });
      network.duplicateAt(0);
      const accepted = owner.getSnapshot();
      expect(accepted.revision).toBe(pending.revision + 1);
      expect(accepted.state.round).toBe(2);
      expect(accepted.state.rematch).toEqual({ status: 'none', requestedBy: null });

      network.flush();
      expect(guest.getSnapshot()).toEqual(accepted);
      expect(owner.getSnapshot().revision).toBe(pending.revision + 1);
    } finally {
      owner.dispose();
      guest.dispose();
    }
  });

  it('does not roll back an accepted rematch when a delayed pending snapshot arrives', () => {
    const network = createInMemoryNetwork();
    const snapshot: SessionSnapshot<TicTacToeMultiplayerState> = {
      sessionId: 'tic-tac-toe-rematch-reordered-snapshots',
      revision: 0,
      ownerId: 'owner',
      state: createTicTacToeMultiplayerState('owner', 'guest'),
    };
    const owner = createSession('owner', network.createTransport('owner'), snapshot);
    const guest = createSession('guest', network.createTransport('guest'), snapshot);

    try {
      owner.dispatch({ type: 'MOVE', index: 0 });
      network.flush();
      guest.dispatch({ type: 'MOVE', index: 3 });
      network.flush();
      owner.dispatch({ type: 'MOVE', index: 1 });
      network.flush();
      guest.dispatch({ type: 'MOVE', index: 4 });
      network.flush();
      owner.dispatch({ type: 'MOVE', index: 2 });
      network.flush();

      expect(owner.getSnapshot().state.game.status).toBe('won');
      expect(guest.getSnapshot()).toEqual(owner.getSnapshot());

      owner.dispatch({ type: 'REMATCH_REQUEST' });
      const delayedPendingSnapshot = network.deliverAt(0);
      expect(delayedPendingSnapshot).toBeDefined();
      expect(guest.getSnapshot().state.rematch).toEqual({
        status: 'pending',
        requestedBy: 'owner',
      });

      guest.dispatch({ type: 'REMATCH_ACCEPT' });
      network.deliverAt(0); // OWNER accepts and queues the completed-rematch snapshot.
      network.deliverAt(0); // GUEST receives the newer, completed-rematch snapshot.

      const accepted = owner.getSnapshot();
      expect(accepted.state.round).toBe(2);
      expect(accepted.state.game.status).toBe('playing');
      expect(accepted.state.game.board).toEqual(Array(9).fill(null));
      expect(accepted.state.rematch).toEqual({ status: 'none', requestedBy: null });
      expect(guest.getSnapshot()).toEqual(accepted);

      // The old pending snapshot is delivered after the accepted rematch.
      network.replay(delayedPendingSnapshot!);

      expect(guest.getSnapshot()).toEqual(accepted);
      expect(guest.getSnapshot().state.round).toBe(2);
      expect(guest.getSnapshot().state.game.status).toBe('playing');
      expect(guest.getSnapshot().state.game.board).toEqual(Array(9).fill(null));
      expect(guest.getSnapshot().state.rematch).toEqual({ status: 'none', requestedBy: null });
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

  it('recovers to the latest OWNER snapshot and ignores delayed pre-recovery broadcasts', () => {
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

      // Guest's accepted move broadcast is deliberately held from the guest.
      guest.dispatch({ type: 'MOVE', index: 3 });
      network.deliverAt(0);
      expect(owner.getSnapshot().revision).toBe(2);

      // OWNER advances again while the guest is recovering.
      owner.dispatch({ type: 'MOVE', index: 1 });
      expect(owner.getSnapshot().revision).toBe(3);

      // Queue: older guest snapshot, newer OWNER snapshot, recovery request.
      expect(guest.requestSnapshot()).toBe(true);
      network.deliverAt(2);
      // OWNER's recovery response is appended after the two delayed broadcasts.
      network.deliverAt(2);
      expect(guest.getSnapshot()).toEqual(owner.getSnapshot());
      expect(guest.isSynchronized()).toBe(true);

      // Deliver the old broadcast after recovery, then the latest regular broadcast.
      network.deliverAt(0);
      network.flush();

      expect(owner.getSnapshot().revision).toBe(3);
      expect(guest.getSnapshot()).toEqual(owner.getSnapshot());
      expect(guest.getSnapshot().state.game.board).toEqual(['X', 'X', null, 'O', null, null, null, null, null]);
    } finally {
      owner.dispose();
      guest.dispose();
    }
  });

  it('recovers a pending rematch after the GUEST reconnects', () => {
    const network = createInMemoryNetwork();
    const initialSnapshot: SessionSnapshot<TicTacToeMultiplayerState> = {
      sessionId: 'tic-tac-toe-rematch-recovery',
      revision: 0,
      ownerId: 'owner',
      state: createTicTacToeMultiplayerState('owner', 'guest'),
    };
    const owner = createSession('owner', network.createTransport('owner'), initialSnapshot);
    let guest = createSession('guest', network.createTransport('guest'), initialSnapshot);

    try {
      owner.dispatch({ type: 'MOVE', index: 0 });
      network.flush();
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
      expect(guest.getSnapshot()).toEqual(completed);

      // The GUEST disconnects before the OWNER's rematch request is delivered.
      guest.dispose();
      owner.dispatch({ type: 'REMATCH_REQUEST' });
      network.flush();

      const pendingRematch = owner.getSnapshot();
      expect(pendingRematch.state.rematch).toEqual({
        status: 'pending',
        requestedBy: 'owner',
      });
      expect(pendingRematch.revision).toBe(completed.revision + 1);

      // A reconnect starts from the last state the GUEST actually received.
      guest = createSession('guest', network.createTransport('guest'), completed);
      expect(guest.getSnapshot().state.rematch.status).toBe('none');
      expect(guest.isSynchronized()).toBe(false);

      expect(guest.requestSnapshot()).toBe(true);
      network.flush();

      expect(guest.isSynchronized()).toBe(true);
      expect(guest.getSnapshot()).toEqual(pendingRematch);

      // Acceptance is sent only after recovery and remains OWNER-authoritative.
      guest.dispatch({ type: 'REMATCH_ACCEPT' });
      expect(guest.getSnapshot()).toEqual(pendingRematch);
      network.flush();

      const rematch = owner.getSnapshot();
      expect(rematch.revision).toBe(pendingRematch.revision + 1);
      expect(rematch.state.round).toBe(2);
      expect(rematch.state.game.status).toBe('playing');
      expect(rematch.state.game.board).toEqual(Array(9).fill(null));
      expect(rematch.state.rematch).toEqual({ status: 'none', requestedBy: null });
      expect(guest.getSnapshot()).toEqual(rematch);
    } finally {
      owner.dispose();
      guest.dispose();
    }
  });

  it('coalesces reconnect recovery requests and ignores a delayed pending-rematch response after acceptance', () => {
    const network = createInMemoryNetwork();
    const completedSnapshot: SessionSnapshot<TicTacToeMultiplayerState> = {
      sessionId: 'tic-tac-toe-rematch-recovery-race',
      revision: 0,
      ownerId: 'owner',
      state: createTicTacToeMultiplayerState('owner', 'guest'),
    };
    const owner = createSession('owner', network.createTransport('owner'), completedSnapshot);
    let guest = createSession('guest', network.createTransport('guest'), completedSnapshot);

    try {
      owner.dispatch({ type: 'MOVE', index: 0 });
      network.flush();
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
      expect(guest.getSnapshot()).toEqual(completed);

      // The guest leaves before receiving the OWNER's pending-rematch snapshot.
      guest.dispose();
      owner.dispatch({ type: 'REMATCH_REQUEST' });
      const pending = owner.getSnapshot();
      expect(pending.state.rematch).toEqual({ status: 'pending', requestedBy: 'owner' });

      // Reconnect from the last snapshot actually received before disconnecting.
      guest = createSession('guest', network.createTransport('guest'), completed);
      expect(guest.requestSnapshot()).toBe(true);
      expect(guest.requestSnapshot()).toBe(true);
      expect(network.queuedCount).toBe(1);

      // Deliver the one coalesced request and retain its pending-rematch response.
      network.deliverAt(0);
      const delayedRecoveryResponse = network.deliverAt(0);
      expect(delayedRecoveryResponse).toBeDefined();
      expect(guest.isSynchronized()).toBe(true);
      expect(guest.getSnapshot()).toEqual(pending);

      guest.dispatch({ type: 'REMATCH_ACCEPT' });
      network.flush();
      const accepted = owner.getSnapshot();
      expect(accepted.revision).toBe(pending.revision + 1);
      expect(accepted.state.round).toBe(2);
      expect(accepted.state.game.status).toBe('playing');
      expect(accepted.state.game.board).toEqual(Array(9).fill(null));
      expect(accepted.state.rematch).toEqual({ status: 'none', requestedBy: null });
      expect(guest.getSnapshot()).toEqual(accepted);

      // A delayed duplicate recovery response must not roll back the accepted rematch.
      network.replay(delayedRecoveryResponse!);
      expect(guest.getSnapshot()).toEqual(accepted);
      expect(guest.isSynchronized()).toBe(true);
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
