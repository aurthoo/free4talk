import { describe, expect, it, vi } from 'vitest';
import type { Free4TalkHostEvent } from './index';
import { createFree4TalkHostSession, getFree4TalkGameAssignment, getFree4TalkRoomStatus } from './host-session';

function createBridgeHarness() {
  const handlers = new Set<(event: Free4TalkHostEvent) => void>();
  let connected = false;
  let initialized = false;
  return {
    bridge: {
      connect: vi.fn(() => { connected = true; }),
      disconnect: vi.fn(() => { connected = false; initialized = false; }),
      subscribe(handler: (event: Free4TalkHostEvent) => void) {
        handlers.add(handler);
        return () => handlers.delete(handler);
      },
      get isConnected() { return connected; },
      get isInitialized() { return initialized; },
    },
    emit(event: Free4TalkHostEvent) {
      if (event.cmd === 'READY') initialized = true;
      handlers.forEach((handler) => handler(event));
    },
    captureHandlers() {
      return [...handlers];
    },
  };
}

function hostEvent(cmd: Free4TalkHostEvent['cmd'], data?: unknown): Free4TalkHostEvent {
  return { cmd, data, raw: { cmd, data } };
}

describe('Free4talk host session', () => {
  it('subscribes before connecting and waits for host READY', () => {
    const harness = createBridgeHarness();
    const session = createFree4TalkHostSession(harness.bridge);
    session.connect();

    expect(harness.bridge.connect).toHaveBeenCalledOnce();
    expect(session.getSnapshot()).toMatchObject({ connected: true, ready: false });

    harness.emit(hostEvent('READY'));
    expect(session.getSnapshot().ready).toBe(true);
  });

  it('tracks ME, participant list, and display mode updates', () => {
    const harness = createBridgeHarness();
    const session = createFree4TalkHostSession(harness.bridge);
    session.connect();
    harness.emit(hostEvent('ME', { id: 'owner-1', role: 'OWNER' }));
    harness.emit(hostEvent('PARTICIPANT_LIST', [
      { id: 'owner-1', role: 'OWNER' },
      { id: 'guest-1', role: 'GUEST' },
      { id: '', role: 'GUEST' },
      { id: 'unknown', role: 'MODERATOR' },
    ]));
    harness.emit(hostEvent('DISPLAY_MODE', 'MINIMIZED'));

    expect(session.getSnapshot()).toMatchObject({
      me: { id: 'owner-1', role: 'OWNER' },
      isOwner: true,
      participants: [
        { id: 'owner-1', role: 'OWNER' },
        { id: 'guest-1', role: 'GUEST' },
      ],
      displayMode: 'MINIMIZED',
    });
  });

  it('does not let malformed or unsupported host data corrupt state', () => {
    const harness = createBridgeHarness();
    const session = createFree4TalkHostSession(harness.bridge);
    session.connect();
    harness.emit(hostEvent('ME', { id: 'p1', role: 'OWNER' }));
    harness.emit(hostEvent('ME', { id: 'p2', role: 'ADMIN' }));
    harness.emit(hostEvent('PARTICIPANT_LIST', 'not-an-array'));
    harness.emit(hostEvent('DISPLAY_MODE', 'HIDDEN'));

    expect(session.getSnapshot()).toMatchObject({
      me: { id: 'p1', role: 'OWNER' },
      isOwner: true,
      // The malformed events are ignored; the published roster carries the
      // authoritative ME entry synthesized from the first valid ME.
      participants: [{ id: 'p1', role: 'OWNER' }],
      displayMode: null,
    });
  });

  it('publishes changes and cleans up listeners on disconnect', () => {
    const harness = createBridgeHarness();
    const session = createFree4TalkHostSession(harness.bridge);
    const listener = vi.fn();
    session.subscribe(listener);
    session.connect();
    harness.emit(hostEvent('ME', { id: 'p1', role: 'GUEST' }));
    expect(listener).toHaveBeenCalled();

    session.disconnect();
    expect(harness.bridge.disconnect).toHaveBeenCalledOnce();
    expect(session.getSnapshot()).toMatchObject({
      connected: false,
      ready: false,
      me: null,
      participants: [],
      displayMode: null,
      isOwner: false,
    });
    const callsAfterDisconnect = listener.mock.calls.length;
    harness.emit(hostEvent('ME', { id: 'p2', role: 'OWNER' }));
    expect(listener).toHaveBeenCalledTimes(callsAfterDisconnect);
  });

  it('clears the previous roster when the host participant identity changes', () => {
    const harness = createBridgeHarness();
    const session = createFree4TalkHostSession(harness.bridge);
    session.connect();
    harness.emit(hostEvent('ME', { id: 'owner-1', role: 'OWNER' }));
    harness.emit(hostEvent('PARTICIPANT_LIST', [
      { id: 'owner-1', role: 'OWNER' },
      { id: 'guest-1', role: 'GUEST' },
    ]));

    harness.emit(hostEvent('ME', { id: 'guest-2', role: 'GUEST' }));
    expect(session.getSnapshot()).toMatchObject({
      me: { id: 'guest-2', role: 'GUEST' },
      isOwner: false,
      participants: [],
    });
  });


  it('clears the previous roster when the same participant changes role', () => {
    const harness = createBridgeHarness();
    const session = createFree4TalkHostSession(harness.bridge);
    session.connect();
    harness.emit(hostEvent('ME', { id: 'player-1', role: 'GUEST' }));
    harness.emit(hostEvent('PARTICIPANT_LIST', [
      { id: 'owner-1', role: 'OWNER' },
      { id: 'player-1', role: 'GUEST' },
    ]));

    harness.emit(hostEvent('ME', { id: 'player-1', role: 'OWNER' }));
    expect(session.getSnapshot()).toMatchObject({
      me: { id: 'player-1', role: 'OWNER' },
      isOwner: true,
      participants: [],
    });
  });

  it('does not clear the roster for a repeated ME identity event', () => {
    const harness = createBridgeHarness();
    const session = createFree4TalkHostSession(harness.bridge);
    session.connect();
    harness.emit(hostEvent('ME', { id: 'owner-1', role: 'OWNER' }));
    harness.emit(hostEvent('PARTICIPANT_LIST', [
      { id: 'owner-1', role: 'OWNER' },
      { id: 'guest-1', role: 'GUEST' },
    ]));

    harness.emit(hostEvent('ME', { id: 'owner-1', role: 'OWNER' }));
    expect(session.getSnapshot().participants).toEqual([
      { id: 'owner-1', role: 'OWNER' },
      { id: 'guest-1', role: 'GUEST' },
    ]);
  });

  it('synthesizes the local participant into a production roster that omits me', () => {
    const harness = createBridgeHarness();
    const session = createFree4TalkHostSession(harness.bridge);
    session.connect();
    // The production host delivers ME first, then a roster of remote
    // participants only, then DISPLAY_MODE and READY.
    harness.emit(hostEvent('ME', { id: 'owner-1', role: 'OWNER' }));
    harness.emit(hostEvent('PARTICIPANT_LIST', [{ id: 'guest-1', role: 'GUEST' }]));
    harness.emit(hostEvent('DISPLAY_MODE', 'NORMAL'));
    harness.emit(hostEvent('READY'));

    expect(session.getSnapshot().participants).toEqual([
      { id: 'guest-1', role: 'GUEST' },
      { id: 'owner-1', role: 'OWNER' },
    ]);
    expect(getFree4TalkRoomStatus(session.getSnapshot())).toBe('ready');
    expect(getFree4TalkGameAssignment(session.getSnapshot())).toEqual({
      owner: { id: 'owner-1', role: 'OWNER' },
      guest: { id: 'guest-1', role: 'GUEST' },
      local: { id: 'owner-1', role: 'OWNER' },
    });
  });

  it('does not mistake a production guest roster for rejoining or host-left', () => {
    const harness = createBridgeHarness();
    const session = createFree4TalkHostSession(harness.bridge);
    session.connect();
    harness.emit(hostEvent('ME', { id: 'guest-1', role: 'GUEST' }));
    harness.emit(hostEvent('PARTICIPANT_LIST', [{ id: 'owner-1', role: 'OWNER' }]));
    harness.emit(hostEvent('READY'));

    expect(getFree4TalkRoomStatus(session.getSnapshot())).toBe('ready');
    expect(getFree4TalkGameAssignment(session.getSnapshot())?.local.id).toBe('guest-1');
  });

  it('keeps OWNER departure terminal for a production roster that omits the local participant', () => {
    const harness = createBridgeHarness();
    const session = createFree4TalkHostSession(harness.bridge);
    session.connect();
    harness.emit(hostEvent('READY'));
    harness.emit(hostEvent('ME', { id: 'guest-1', role: 'GUEST' }));
    harness.emit(hostEvent('PARTICIPANT_LIST', [{ id: 'owner-1', role: 'OWNER' }]));
    expect(getFree4TalkGameAssignment(session.getSnapshot())).not.toBeNull();

    // The production host reports departure as an empty remote roster.
    harness.emit(hostEvent('PARTICIPANT_LIST', []));
    expect(getFree4TalkRoomStatus(session.getSnapshot())).toBe('owner-left');
    expect(getFree4TalkGameAssignment(session.getSnapshot())).toBeNull();

    // A stale roster delivery must not resurrect the room.
    harness.emit(hostEvent('PARTICIPANT_LIST', [{ id: 'owner-1', role: 'OWNER' }]));
    expect(session.getSnapshot().participants).toEqual([{ id: 'guest-1', role: 'GUEST' }]);
    expect(getFree4TalkRoomStatus(session.getSnapshot())).toBe('owner-left');
  });

  it('refreshes the authoritative local entry when a roster repeats the local id', () => {
    // Robustness: if a host ever includes the local participant, ME stays
    // authoritative for the local entry instead of creating a duplicate.
    const harness = createBridgeHarness();
    const session = createFree4TalkHostSession(harness.bridge);
    session.connect();
    harness.emit(hostEvent('READY'));
    harness.emit(hostEvent('ME', { id: 'guest-1', role: 'GUEST' }));
    harness.emit(hostEvent('PARTICIPANT_LIST', [
      { id: 'guest-1', role: 'GUEST' },
      { id: 'owner-1', role: 'OWNER' },
    ]));

    expect(session.getSnapshot().participants).toEqual([
      { id: 'guest-1', role: 'GUEST' },
      { id: 'owner-1', role: 'OWNER' },
    ]);
    expect(getFree4TalkRoomStatus(session.getSnapshot())).toBe('ready');
  });

  it('distinguishes an OWNER departure from a guest waiting for the room', () => {
    expect(getFree4TalkRoomStatus({
      connected: true,
      ready: true,
      me: { id: 'guest-1', role: 'GUEST' },
      participants: [{ id: 'guest-1', role: 'GUEST' }],
      displayMode: 'NORMAL',
      isOwner: false,
    })).toBe('owner-left');
  });

  it('reports when an OWNER is waiting for an opponent', () => {
    expect(getFree4TalkRoomStatus({
      connected: true,
      ready: true,
      me: { id: 'owner-1', role: 'OWNER' },
      participants: [{ id: 'owner-1', role: 'OWNER' }],
      displayMode: 'NORMAL',
      isOwner: true,
    })).toBe('waiting-for-opponent');
  });

  it('does not declare a room ready before the local participant appears in the roster', () => {
    expect(getFree4TalkRoomStatus({
      connected: true,
      ready: true,
      me: { id: 'guest-1', role: 'GUEST' },
      participants: [{ id: 'owner-1', role: 'OWNER' }],
      displayMode: 'NORMAL',
      isOwner: false,
    })).toBe('rejoining');
  });

  it('ignores queued events from a previous connection after reconnect', () => {
    const harness = createBridgeHarness();
    const session = createFree4TalkHostSession(harness.bridge);
    session.connect();
    harness.emit(hostEvent('ME', { id: 'owner-old', role: 'OWNER' }));
    const staleCallbacks = harness.captureHandlers();

    session.disconnect();
    session.connect();
    harness.emit(hostEvent('ME', { id: 'owner-new', role: 'OWNER' }));
    expect(session.getSnapshot().me).toEqual({ id: 'owner-new', role: 'OWNER' });

    // Simulate a callback already queued by the old bridge subscription.
    staleCallbacks.forEach((callback) => callback(hostEvent('ME', {
      id: 'stale-owner', role: 'OWNER',
    })));
    expect(session.getSnapshot().me).toEqual({ id: 'owner-new', role: 'OWNER' });
  });


  it('returns a game assignment only for a complete, consistent OWNER/GUEST roster', () => {
    const snapshot = {
      connected: true,
      ready: true,
      me: { id: 'guest-1', role: 'GUEST' as const },
      participants: [
        { id: 'owner-1', role: 'OWNER' as const },
        { id: 'guest-1', role: 'GUEST' as const },
      ],
      displayMode: 'NORMAL' as const,
      isOwner: false,
    };

    expect(getFree4TalkGameAssignment(snapshot)).toEqual({
      owner: { id: 'owner-1', role: 'OWNER' },
      guest: { id: 'guest-1', role: 'GUEST' },
      local: { id: 'guest-1', role: 'GUEST' },
    });
    expect(getFree4TalkGameAssignment({ ...snapshot, ready: false })).toBeNull();
    expect(getFree4TalkGameAssignment({
      ...snapshot,
      participants: [{ id: 'owner-1', role: 'OWNER' }],
    })).toBeNull();
    expect(getFree4TalkGameAssignment({
      ...snapshot,
      participants: [
        { id: 'owner-1', role: 'OWNER' },
        { id: 'guest-1', role: 'GUEST' },
        { id: 'spectator-1', role: 'GUEST' },
      ],
    })).toBeNull();
  });

  it('invalidates the game assignment during participant replacement and role transitions', async () => {
    const { getFree4TalkGameAssignment } = await import('./host-session');
    const base = {
      connected: true,
      ready: true,
      me: { id: 'guest-1', role: 'GUEST' as const },
      participants: [
        { id: 'owner-1', role: 'OWNER' as const },
        { id: 'guest-1', role: 'GUEST' as const },
      ],
      displayMode: 'NORMAL' as const,
      isOwner: false,
    };

    expect(getFree4TalkGameAssignment({
      ...base,
      participants: [
        { id: 'owner-2', role: 'OWNER' },
        { id: 'guest-1', role: 'GUEST' },
      ],
    })).not.toBeNull();

    // A stale local role must not authorize the replacement assignment.
    expect(getFree4TalkGameAssignment({
      ...base,
      participants: [
        { id: 'owner-1', role: 'GUEST' },
        { id: 'guest-1', role: 'OWNER' },
      ],
    })).toBeNull();

    // A participant promoted to OWNER is not still authorized as GUEST.
    expect(getFree4TalkGameAssignment({
      ...base,
      me: { id: 'guest-1', role: 'OWNER' },
      participants: [
        { id: 'owner-1', role: 'OWNER' },
        { id: 'guest-1', role: 'GUEST' },
      ],
    })).toBeNull();
  });


  it('invalidates an active game assignment when the OWNER leaves the room', () => {
    const active = {
      connected: true,
      ready: true,
      me: { id: 'guest-1', role: 'GUEST' as const },
      participants: [
        { id: 'owner-1', role: 'OWNER' as const },
        { id: 'guest-1', role: 'GUEST' as const },
      ],
      displayMode: 'NORMAL' as const,
      isOwner: false,
    };
    expect(getFree4TalkGameAssignment(active)).not.toBeNull();

    const ownerLeft = {
      ...active,
      participants: [{ id: 'guest-1', role: 'GUEST' as const }],
    };
    expect(getFree4TalkGameAssignment(ownerLeft)).toBeNull();
    expect(getFree4TalkRoomStatus(ownerLeft)).toBe('owner-left');
  });

  it('does not revive a departed OWNER room from a delayed stale roster', () => {
    const harness = createBridgeHarness();
    const session = createFree4TalkHostSession(harness.bridge);
    session.connect();
    harness.emit(hostEvent('READY'));
    harness.emit(hostEvent('ME', { id: 'guest-1', role: 'GUEST' }));
    harness.emit(hostEvent('PARTICIPANT_LIST', [
      { id: 'owner-1', role: 'OWNER' },
      { id: 'guest-1', role: 'GUEST' },
    ]));
    expect(getFree4TalkGameAssignment(session.getSnapshot())).not.toBeNull();

    harness.emit(hostEvent('PARTICIPANT_LIST', [
      { id: 'guest-1', role: 'GUEST' },
    ]));
    expect(getFree4TalkRoomStatus(session.getSnapshot())).toBe('owner-left');

    // A delayed roster from before departure must not restore game authority.
    harness.emit(hostEvent('PARTICIPANT_LIST', [
      { id: 'owner-1', role: 'OWNER' },
      { id: 'guest-1', role: 'GUEST' },
    ]));
    expect(session.getSnapshot().participants).toEqual([
      { id: 'guest-1', role: 'GUEST' },
    ]);
    expect(getFree4TalkGameAssignment(session.getSnapshot())).toBeNull();
    expect(getFree4TalkRoomStatus(session.getSnapshot())).toBe('owner-left');
    session.disconnect();
  });

  it('allows a fresh OWNER assignment only after a new connection lifecycle', () => {
    const harness = createBridgeHarness();
    const session = createFree4TalkHostSession(harness.bridge);
    session.connect();
    harness.emit(hostEvent('READY'));
    harness.emit(hostEvent('ME', { id: 'guest-1', role: 'GUEST' }));
    harness.emit(hostEvent('PARTICIPANT_LIST', [
      { id: 'owner-1', role: 'OWNER' },
      { id: 'guest-1', role: 'GUEST' },
    ]));
    harness.emit(hostEvent('PARTICIPANT_LIST', [
      { id: 'guest-1', role: 'GUEST' },
    ]));
    expect(getFree4TalkGameAssignment(session.getSnapshot())).toBeNull();

    session.disconnect();
    session.connect();
    harness.emit(hostEvent('READY'));
    harness.emit(hostEvent('ME', { id: 'guest-1', role: 'GUEST' }));
    harness.emit(hostEvent('PARTICIPANT_LIST', [
      { id: 'owner-2', role: 'OWNER' },
      { id: 'guest-1', role: 'GUEST' },
    ]));
    expect(getFree4TalkGameAssignment(session.getSnapshot())?.owner.id).toBe('owner-2');
    session.disconnect();
  });

  it('makes connect and disconnect idempotent', () => {
    const harness = createBridgeHarness();
    const session = createFree4TalkHostSession(harness.bridge);
    session.connect();
    session.connect();
    expect(harness.bridge.connect).toHaveBeenCalledOnce();
    session.disconnect();
    session.disconnect();
    expect(harness.bridge.disconnect).toHaveBeenCalledOnce();
  });

  it('invalidates the departed GUEST and authorizes only the replacement after a fresh roster', () => {
    const harness = createBridgeHarness();
    const session = createFree4TalkHostSession(harness.bridge);
    session.connect();
    harness.emit(hostEvent('READY'));
    harness.emit(hostEvent('ME', { id: 'owner-1', role: 'OWNER' }));
    harness.emit(hostEvent('PARTICIPANT_LIST', [
      { id: 'owner-1', role: 'OWNER' },
      { id: 'guest-old', role: 'GUEST' },
    ]));

    const active = session.getSnapshot();
    expect(getFree4TalkGameAssignment(active)?.guest.id).toBe('guest-old');

    harness.emit(hostEvent('PARTICIPANT_LIST', [
      { id: 'owner-1', role: 'OWNER' },
    ]));
    expect(getFree4TalkGameAssignment(session.getSnapshot())).toBeNull();
    expect(getFree4TalkRoomStatus(session.getSnapshot())).toBe('waiting-for-opponent');

    harness.emit(hostEvent('PARTICIPANT_LIST', [
      { id: 'owner-1', role: 'OWNER' },
      { id: 'guest-new', role: 'GUEST' },
    ]));
    const replacement = getFree4TalkGameAssignment(session.getSnapshot());
    expect(replacement?.guest).toEqual({ id: 'guest-new', role: 'GUEST' });
    expect(replacement?.guest.id).not.toBe(active.participants[1]?.id);
  });

  it('treats roster omission of the local participant as non-terminal', () => {
    // Production hosts deliver rosters of remote participants only, so a
    // roster that does not list the local participant is the normal state and
    // must not invalidate an active assignment or force a rejoin.
    const harness = createBridgeHarness();
    const session = createFree4TalkHostSession(harness.bridge);
    session.connect();
    harness.emit(hostEvent('READY'));
    harness.emit(hostEvent('ME', { id: 'guest-1', role: 'GUEST' }));
    harness.emit(hostEvent('PARTICIPANT_LIST', [
      { id: 'owner-1', role: 'OWNER' },
      { id: 'guest-1', role: 'GUEST' },
    ]));
    expect(getFree4TalkGameAssignment(session.getSnapshot())).not.toBeNull();

    harness.emit(hostEvent('PARTICIPANT_LIST', [
      { id: 'owner-1', role: 'OWNER' },
    ]));
    const omitted = session.getSnapshot();
    expect(omitted.participants).toEqual([
      { id: 'owner-1', role: 'OWNER' },
      { id: 'guest-1', role: 'GUEST' },
    ]);
    expect(getFree4TalkRoomStatus(omitted)).toBe('ready');
    expect(getFree4TalkGameAssignment(omitted)?.local.id).toBe('guest-1');
  });

  it('publishes OWNER departure as a terminal guest state without electing a replacement', () => {
    const harness = createBridgeHarness();
    const session = createFree4TalkHostSession(harness.bridge);
    const updates: ReturnType<typeof session.getSnapshot>[] = [];
    session.subscribe((snapshot) => updates.push(snapshot));
    session.connect();
    harness.emit(hostEvent('READY'));
    harness.emit(hostEvent('ME', { id: 'guest-1', role: 'GUEST' }));
    harness.emit(hostEvent('PARTICIPANT_LIST', [
      { id: 'owner-1', role: 'OWNER' },
      { id: 'guest-1', role: 'GUEST' },
    ]));
    expect(getFree4TalkGameAssignment(session.getSnapshot())).not.toBeNull();

    const updatesBeforeDeparture = updates.length;
    harness.emit(hostEvent('PARTICIPANT_LIST', [
      { id: 'guest-1', role: 'GUEST' },
    ]));

    const departed = session.getSnapshot();
    expect(updates.length).toBeGreaterThan(updatesBeforeDeparture);
    expect(departed.me).toEqual({ id: 'guest-1', role: 'GUEST' });
    expect(departed.participants).toEqual([{ id: 'guest-1', role: 'GUEST' }]);
    expect(departed.participants.some((participant) => participant.role === 'OWNER')).toBe(false);
    expect(getFree4TalkGameAssignment(departed)).toBeNull();
    expect(getFree4TalkRoomStatus(departed)).toBe('owner-left');
  });

});
