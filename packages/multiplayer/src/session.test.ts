import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAuthoritativeSession } from './session';
import type { GameEnvelope, GameTransport, SessionSnapshot } from './index';

type State = { count: number };
type Action = { amount: number };

function createTransport() {
  let handler: ((message: GameEnvelope) => void) | undefined;
  const sendReliable = vi.fn((_message: GameEnvelope, _to?: readonly string[]) => true);
  const sendEphemeral = vi.fn(() => true);
  const transport: GameTransport = {
    sendReliable, sendEphemeral,
    subscribe(next) {
      handler = next;
      return () => { handler = undefined; };
    },
  };
  return {
    transport,
    sendReliable,
    emit(message: GameEnvelope) { handler?.(message); },
    captureHandler() { return handler; },
  };
}

function makeSnapshot(ownerId: string, revision = 0): SessionSnapshot<State> {
  return { sessionId: 'session-1', revision, ownerId, state: { count: 0 } };
}

function makeEnvelope(type: string, payload: unknown, senderId = 'peer'): GameEnvelope {
  return {
    protocolVersion: 1, sessionId: 'session-1', messageId: 'incoming-1',
    sequence: 1, senderId, type, payload, sentAt: 100,
  };
}

const isAction = (value: unknown): value is Action =>
  typeof value === 'object' && value !== null &&
  'amount' in value && typeof value.amount === 'number' && Number.isFinite(value.amount);

const isState = (value: unknown): value is State =>
  typeof value === 'object' && value !== null &&
  'count' in value && typeof value.count === 'number' && Number.isFinite(value.count);

/** Permissive fixture predicate: generic coordinator tests do not exercise seat assignment. */
const authorizeEveryone = (): boolean => true;

describe('authoritative multiplayer session', () => {
  afterEach(() => { vi.useRealTimers(); });
  it('validates, reduces and broadcasts actions at the OWNER', () => {
    const h = createTransport();
    const session = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner'), localPlayerId: 'owner', transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction, isState, validateAction: (_state, action) => action.amount > 0,
      reduce: (state, action) => ({ count: state.count + action.amount }),
      now: () => 123, createMessageId: (sequence) => `owner:${sequence}`,
    });
    session.dispatch({ amount: 2 });
    expect(session.getSnapshot()).toEqual({ ...makeSnapshot('owner', 1), state: { count: 2 } });
    expect(h.sendReliable).toHaveBeenCalledWith(expect.objectContaining({
      type: 'SESSION_SNAPSHOT', payload: session.getSnapshot(), senderId: 'owner',
    }));
  });

  it('passes one authoritative timestamp to validation and reduction', () => {
    const h = createTransport();
    const validateAction = vi.fn(() => true);
    const reduce = vi.fn((state: State, action: Action) => ({ count: state.count + action.amount }));
    const now = vi.fn().mockReturnValueOnce(123).mockReturnValueOnce(456);
    const session = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner'),
      localPlayerId: 'owner',
      transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction,
      isState,
      validateAction,
      reduce,
      now,
    });

    session.dispatch({ amount: 2 });

    expect(validateAction).toHaveBeenCalledWith({ count: 0 }, { amount: 2 }, 'owner', 123);
    expect(reduce).toHaveBeenCalledWith({ count: 0 }, { amount: 2 }, 'owner', 123);
    expect(session.getSnapshot().state).toEqual({ count: 2 });
    session.dispose();
  });

  it('uses the OWNER timestamp when reducing a GUEST-submitted action', () => {
    const h = createTransport();
    const validateAction = vi.fn(() => true);
    const reduce = vi.fn((state: State, action: Action) => ({ count: state.count + action.amount }));
    const now = vi.fn().mockReturnValueOnce(789).mockReturnValueOnce(900);
    const session = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner'),
      localPlayerId: 'owner',
      transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction,
      isState,
      validateAction,
      reduce,
      now,
    });

    h.emit({ ...makeEnvelope('SESSION_ACTION', { amount: 3 }, 'guest'), sentAt: 1 });

    expect(validateAction).toHaveBeenCalledWith({ count: 0 }, { amount: 3 }, 'guest', 789);
    expect(reduce).toHaveBeenCalledWith({ count: 0 }, { amount: 3 }, 'guest', 789);
    expect(session.getSnapshot().state).toEqual({ count: 3 });
    session.dispose();
  });

  it('contains OWNER snapshot broadcast failures after committing an accepted action', () => {
    const h = createTransport();
    const onDiagnostic = vi.fn();
    const session = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner'), localPlayerId: 'owner', transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction, isState, validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
      onDiagnostic,
    });

    h.sendReliable.mockReturnValueOnce(false);
    expect(() => session.dispatch({ amount: 2 })).not.toThrow();
    expect(session.getSnapshot()).toEqual({ ...makeSnapshot('owner', 1), state: { count: 2 } });
    expect(onDiagnostic).toHaveBeenCalledWith({
      code: 'transport.send_failed', level: 'warning', details: { reason: 'snapshot_broadcast' },
    });

    h.sendReliable.mockImplementationOnce(() => { throw new Error('transport unavailable'); });
    expect(() => session.dispatch({ amount: 3 })).not.toThrow();
    expect(session.getSnapshot()).toEqual({ ...makeSnapshot('owner', 2), state: { count: 5 } });
    expect(onDiagnostic).toHaveBeenCalledTimes(2);
    session.dispose();
  });

  it('contains failed and thrown guest action sends without optimistic state changes', () => {
    const h = createTransport();
    const onDiagnostic = vi.fn();
    const session = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner'), localPlayerId: 'guest', transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction, isState, validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
      onDiagnostic,
    });

    h.sendReliable.mockReturnValueOnce(false);
    expect(() => session.dispatch({ amount: 2 })).not.toThrow();
    expect(session.getSnapshot()).toEqual(makeSnapshot('owner'));
    expect(onDiagnostic).toHaveBeenCalledWith({
      code: 'transport.send_failed', level: 'warning', details: { reason: 'action_dispatch' },
    });

    h.sendReliable.mockImplementationOnce(() => { throw new Error('transport unavailable'); });
    expect(() => session.dispatch({ amount: 3 })).not.toThrow();
    expect(session.getSnapshot()).toEqual(makeSnapshot('owner'));
    expect(onDiagnostic).toHaveBeenCalledTimes(2);
    session.dispose();
  });

  it('contains failed OWNER snapshot responses without changing authority', () => {
    const h = createTransport();
    const onDiagnostic = vi.fn();
    const owner = createAuthoritativeSession<State, Action>({
      initialSnapshot: { ...makeSnapshot('owner', 4), state: { count: 9 } },
      localPlayerId: 'owner', transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction, isState, validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
      onDiagnostic,
    });

    h.sendReliable.mockReturnValueOnce(false);
    expect(() => h.emit(makeEnvelope('SESSION_SNAPSHOT_REQUEST', { knownRevision: 2 }, 'guest'))).not.toThrow();
    expect(onDiagnostic).toHaveBeenCalledWith({
      code: 'transport.send_failed', level: 'warning', details: { reason: 'snapshot_response' },
    });
    expect(owner.getSnapshot()).toEqual({ ...makeSnapshot('owner', 4), state: { count: 9 } });

    h.sendReliable.mockImplementationOnce(() => { throw new Error('transport unavailable'); });
    expect(() => h.emit({ ...makeEnvelope('SESSION_SNAPSHOT_REQUEST', { knownRevision: 3 }, 'guest'), sequence: 2 })).not.toThrow();
    expect(onDiagnostic).toHaveBeenCalledTimes(2);
    expect(owner.getSnapshot().ownerId).toBe('owner');
    owner.dispose();
  });

  it('routes non-owner actions to the OWNER without optimistic state changes', () => {
    const h = createTransport();
    const session = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner'), localPlayerId: 'guest', transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction, isState, validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
    });
    session.dispatch({ amount: 1 });
    expect(session.getSnapshot()).toEqual(makeSnapshot('owner'));
    expect(h.sendReliable).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'SESSION_ACTION', payload: { amount: 1 } }), ['owner'],
    );
  });

  it('OWNER rejects invalid actions and mismatched sessions', () => {
    const h = createTransport();
    const validateAction = vi.fn(() => false);
    const session = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner'), localPlayerId: 'owner', transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction, isState, validateAction,
      reduce: (state, action) => ({ count: state.count + action.amount }),
    });
    h.emit(makeEnvelope('SESSION_ACTION', { amount: 1 }));
    h.emit({ ...makeEnvelope('SESSION_ACTION', { amount: 1 }), sessionId: 'other' });
    expect(validateAction).toHaveBeenCalledTimes(1);
    expect(session.getSnapshot()).toEqual(makeSnapshot('owner'));
    expect(h.sendReliable).not.toHaveBeenCalled();
  });

  it('accepts only newer snapshots from the current OWNER', () => {
    const h = createTransport();
    const session = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner'), localPlayerId: 'guest', transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction, isState, validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
    });
    h.emit(makeEnvelope('SESSION_SNAPSHOT', { ...makeSnapshot('owner', 2), state: { count: 5 } }, 'owner'));
    h.emit({ ...makeEnvelope('SESSION_SNAPSHOT', { ...makeSnapshot('owner', 1), state: { count: 3 } }, 'owner'), sequence: 2 });
    h.emit(makeEnvelope('SESSION_SNAPSHOT', { ...makeSnapshot('attacker', 3), state: { count: 99 } }, 'attacker'));
    expect(session.getSnapshot()).toEqual({ ...makeSnapshot('owner', 2), state: { count: 5 } });
    h.emit({ ...makeEnvelope('SESSION_SNAPSHOT', { ...makeSnapshot('owner', 3), state: { count: 'invalid' } }, 'owner'), sequence: 3 });
    expect(session.getSnapshot()).toEqual({ ...makeSnapshot('owner', 2), state: { count: 5 } });
  });


  it('requests and receives an authoritative snapshot after reconnect', () => {
    const ownerHarness = createTransport();
    const guestHarness = createTransport();
    const owner = createAuthoritativeSession<State, Action>({
      initialSnapshot: { ...makeSnapshot('owner', 4), state: { count: 9 } },
      localPlayerId: 'owner', transport: ownerHarness.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction, isState, validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
    });
    const guest = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner', 3),
      localPlayerId: 'guest', transport: guestHarness.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction, isState, validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
    });

    expect(guest.isSynchronized()).toBe(false);
    expect(guest.requestSnapshot()).toBe(true);
    const request = guestHarness.sendReliable.mock.calls[0]?.[0];
    expect(request).toMatchObject({ type: 'SESSION_SNAPSHOT_REQUEST', payload: { knownRevision: 3 } });

    ownerHarness.emit(makeEnvelope('SESSION_SNAPSHOT_REQUEST', { knownRevision: 7 }, 'guest'));
    const response = ownerHarness.sendReliable.mock.calls[0]?.[0];
    if (!response) throw new Error('Expected OWNER to respond with a snapshot.');
    expect(response).toMatchObject({
      type: 'SESSION_SNAPSHOT',
      payload: { revision: 4, state: { count: 9 } },
    });
    guestHarness.emit({ ...response, senderId: 'owner', sequence: 1, messageId: 'owner:1' });
    expect(guest.isSynchronized()).toBe(true);
    expect(guest.getSnapshot()).toEqual({ ...makeSnapshot('owner', 4), state: { count: 9 } });
  });

  it('rejects snapshot requests from unassigned participants', () => {
    const ownerHarness = createTransport();
    const onDiagnostic = vi.fn();
    const owner = createAuthoritativeSession<State, Action>({
      initialSnapshot: { ...makeSnapshot('owner', 4), state: { count: 9 } },
      localPlayerId: 'owner', transport: ownerHarness.transport,
      isAction, isState, validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
      isAuthorizedParticipant: (_state, senderId) => senderId === 'guest',
      onDiagnostic,
    });

    // An authorized GUEST request still receives the current snapshot.
    ownerHarness.emit(makeEnvelope('SESSION_SNAPSHOT_REQUEST', { knownRevision: 1 }, 'guest'));
    const response = ownerHarness.sendReliable.mock.calls[0]?.[0];
    if (!response) throw new Error('Expected OWNER to respond to the authorized guest.');
    expect(response).toMatchObject({
      type: 'SESSION_SNAPSHOT',
      payload: { revision: 4, state: { count: 9 } },
    });

    // A host-authenticated but unassigned sender receives no response.
    ownerHarness.sendReliable.mockClear();
    onDiagnostic.mockClear();
    ownerHarness.emit({
      ...makeEnvelope('SESSION_SNAPSHOT_REQUEST', { knownRevision: 1 }, 'spectator'),
      sequence: 2,
    });
    expect(ownerHarness.sendReliable).not.toHaveBeenCalled();
    expect(onDiagnostic).toHaveBeenCalledWith({
      code: 'session.message_rejected',
      level: 'warning',
      details: { reason: 'unauthorized_sender', messageType: 'SESSION_SNAPSHOT_REQUEST' },
    });
    owner.dispose();
  });

  it('does not accept unsolicited stale snapshots or malformed recovery requests', () => {
    const h = createTransport();
    const guest = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner', 3), localPlayerId: 'guest', transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction, isState, validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
    });
    h.emit(makeEnvelope('SESSION_SNAPSHOT', { ...makeSnapshot('owner', 2), state: { count: 2 } }, 'owner'));
    expect(guest.getSnapshot()).toEqual(makeSnapshot('owner', 3));
    expect(guest.isSynchronized()).toBe(false);
    expect(guest.requestSnapshot()).toBe(true);
    h.emit({ ...makeEnvelope('SESSION_SNAPSHOT', { ...makeSnapshot('owner', 2), state: { count: 2 } }, 'owner'), sequence: 2 });
    expect(guest.getSnapshot()).toEqual(makeSnapshot('owner', 3));
    expect(guest.isSynchronizing()).toBe(true);
    h.emit({ ...makeEnvelope('SESSION_SNAPSHOT', { ...makeSnapshot('owner', 4), state: { count: 4 } }, 'owner'), sequence: 3 });
    expect(guest.getSnapshot()).toEqual({ ...makeSnapshot('owner', 4), state: { count: 4 } });
    expect(guest.isSynchronizing()).toBe(false);
    guest.dispose();
  });



  it('retries a lost snapshot request and stops after the configured attempts', () => {
    vi.useFakeTimers();
    const h = createTransport();
    const guest = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner', 4), localPlayerId: 'guest', transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction, isState, validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
      snapshotRequestTimeoutMs: 1_000,
      snapshotRequestMaxAttempts: 3,
    });

    expect(guest.requestSnapshot()).toBe(true);
    expect(guest.isSynchronizing()).toBe(true);
    expect(h.sendReliable).toHaveBeenCalledTimes(1);
    expect(guest.requestSnapshot()).toBe(true);
    expect(h.sendReliable).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1_000);
    expect(h.sendReliable).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1_000);
    expect(h.sendReliable).toHaveBeenCalledTimes(3);
    expect(guest.isSynchronizing()).toBe(true);
    vi.advanceTimersByTime(1_000);
    expect(guest.isSynchronizing()).toBe(false);
    expect(guest.isSynchronized()).toBe(false);

    expect(guest.requestSnapshot()).toBe(true);
    expect(h.sendReliable).toHaveBeenCalledTimes(4);
    guest.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('notifies subscribers when synchronization starts, succeeds, and times out', () => {
    vi.useFakeTimers();
    const h = createTransport();
    const guest = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner'), localPlayerId: 'guest', transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction, isState, validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
      snapshotRequestTimeoutMs: 500,
      snapshotRequestMaxAttempts: 1,
    });
    const statuses: boolean[] = [];
    guest.subscribeSynchronization((value) => statuses.push(value));

    guest.requestSnapshot();
    expect(statuses).toEqual([true]);
    vi.advanceTimersByTime(500);
    expect(statuses).toEqual([true, false]);
    expect(guest.requestSnapshot()).toBe(true);
    h.emit({ ...makeEnvelope('SESSION_SNAPSHOT', makeSnapshot('owner', 2), 'owner'), sequence: 2 });
    expect(statuses).toEqual([true, false, true, false]);
    guest.dispose();
  });

  it('clears the retry timer when the OWNER snapshot arrives', () => {
    vi.useFakeTimers();
    const h = createTransport();
    const guest = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner', 2), localPlayerId: 'guest', transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction, isState, validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
      snapshotRequestTimeoutMs: 1_000,
    });
    guest.requestSnapshot();
    h.emit({ ...makeEnvelope('SESSION_SNAPSHOT', { ...makeSnapshot('owner', 3), state: { count: 3 } }, 'owner'), sequence: 1 });
    expect(guest.isSynchronized()).toBe(true);
    expect(guest.isSynchronizing()).toBe(false);
    vi.advanceTimersByTime(5_000);
    expect(h.sendReliable).toHaveBeenCalledTimes(1);
    guest.dispose();
  });

  it('re-establishes per-peer sequence baselines during reconnect recovery', () => {
    const ownerHarness = createTransport();
    const owner = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner'), localPlayerId: 'owner', transport: ownerHarness.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction, isState, validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
    });

    ownerHarness.emit({ ...makeEnvelope('SESSION_ACTION', { amount: 1 }, 'guest'), sequence: 12 });
    expect(owner.getSnapshot().state.count).toBe(1);
    ownerHarness.emit({ ...makeEnvelope('SESSION_SNAPSHOT_REQUEST', { knownRevision: 1 }, 'guest'), sequence: 1 });
    ownerHarness.emit({ ...makeEnvelope('SESSION_ACTION', { amount: 1 }, 'guest'), sequence: 2 });
    expect(owner.getSnapshot().state.count).toBe(2);
  });

  it('ignores already-queued transport callbacks after disposal', () => {
    const h = createTransport();
    const session = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner'),
      localPlayerId: 'owner',
      transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction,
      isState,
      validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
    });
    const listener = vi.fn();
    session.subscribe(listener);
    const queuedCallback = h.captureHandler();
    session.dispose();

    queuedCallback?.(makeEnvelope('SESSION_ACTION', { amount: 5 }, 'guest'));
    session.dispatch({ amount: 3 });

    expect(session.getSnapshot()).toEqual(makeSnapshot('owner'));
    expect(h.sendReliable).not.toHaveBeenCalled();
    expect(session.requestSnapshot()).toBe(false);
    expect(listener).not.toHaveBeenCalled();
    session.dispose();
  });


  it('reports snapshot recovery retries, timeout, and received snapshots', () => {
    vi.useFakeTimers();
    const h = createTransport();
    const onDiagnostic = vi.fn();
    const guest = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner'),
      localPlayerId: 'guest',
      transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction,
      isState,
      validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
      snapshotRequestTimeoutMs: 500,
      snapshotRequestMaxAttempts: 1,
      onDiagnostic,
    });

    guest.requestSnapshot();
    expect(onDiagnostic).toHaveBeenCalledWith(expect.objectContaining({
      code: 'session.snapshot_requested',
      level: 'info',
    }));
    vi.advanceTimersByTime(500);
    expect(onDiagnostic).toHaveBeenCalledWith(expect.objectContaining({
      code: 'session.snapshot_timeout',
      level: 'error',
    }));

    guest.requestSnapshot();
    h.emit({ ...makeEnvelope('SESSION_SNAPSHOT', makeSnapshot('owner', 2), 'owner'), sequence: 2 });
    expect(onDiagnostic).toHaveBeenCalledWith(expect.objectContaining({
      code: 'session.snapshot_received',
      level: 'info',
      details: { revision: 2 },
    }));
    guest.dispose();
  });

  it('survives repeated recovery attempts and ignores a non-newer delayed response', () => {
    vi.useFakeTimers();
    const h = createTransport();
    const guest = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner', 3),
      localPlayerId: 'guest',
      transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction,
      isState,
      validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
      snapshotRequestTimeoutMs: 500,
      snapshotRequestMaxAttempts: 1,
    });

    expect(guest.requestSnapshot()).toBe(true);
    vi.advanceTimersByTime(500);
    expect(guest.isSynchronizing()).toBe(false);

    expect(guest.requestSnapshot()).toBe(true);
    expect(guest.isSynchronizing()).toBe(true);

    // A response from the previous attempt arrives after the retry started.
    h.emit({
      ...makeEnvelope('SESSION_SNAPSHOT', { ...makeSnapshot('owner', 3), state: { count: 3 } }, 'owner'),
      sequence: 1,
    });
    expect(guest.getSnapshot()).toEqual({ ...makeSnapshot('owner', 3), state: { count: 3 } });
    expect(guest.isSynchronizing()).toBe(false);

    // The delayed equal-revision response is a valid baseline; a newer OWNER snapshot advances it.
    h.emit({
      ...makeEnvelope('SESSION_SNAPSHOT', { ...makeSnapshot('owner', 4), state: { count: 4 } }, 'owner'),
      sequence: 2,
    });
    expect(guest.getSnapshot()).toEqual({ ...makeSnapshot('owner', 4), state: { count: 4 } });
    expect(guest.isSynchronizing()).toBe(false);

    vi.advanceTimersByTime(2_000);
    expect(h.sendReliable).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
    guest.dispose();
  });

  it('handles a failed retry send without leaving recovery pending', () => {
    vi.useFakeTimers();
    const h = createTransport();
    const onDiagnostic = vi.fn();
    const guest = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner', 2), localPlayerId: 'guest', transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction, isState, validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
      snapshotRequestTimeoutMs: 500, snapshotRequestMaxAttempts: 2, onDiagnostic,
    });
    expect(guest.requestSnapshot()).toBe(true);
    h.sendReliable.mockReturnValueOnce(false);
    vi.advanceTimersByTime(500);
    expect(guest.isSynchronizing()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    expect(onDiagnostic).toHaveBeenCalledWith({
      code: 'session.snapshot_retry', level: 'error', details: { reason: 'send_failed' },
    });
    guest.dispose();
  });

  it('contains thrown transport errors during initial and retry snapshot sends', () => {
    vi.useFakeTimers();
    const h = createTransport();
    h.sendReliable.mockImplementationOnce(() => { throw new Error('transport unavailable'); });
    const guest = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner'), localPlayerId: 'guest', transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction, isState, validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
      snapshotRequestTimeoutMs: 500, snapshotRequestMaxAttempts: 2,
    });
    expect(guest.requestSnapshot()).toBe(false);
    expect(guest.isSynchronizing()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    expect(guest.requestSnapshot()).toBe(true);
    h.sendReliable.mockImplementationOnce(() => { throw new Error('transport unavailable'); });
    expect(() => vi.advanceTimersByTime(500)).not.toThrow();
    expect(guest.isSynchronizing()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    guest.dispose();
  });

  it('cancels active recovery and prevents callbacks or sends after disposal', () => {
    vi.useFakeTimers();
    const h = createTransport();
    const onDiagnostic = vi.fn();
    const guest = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner'), localPlayerId: 'guest', transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction, isState, validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
      snapshotRequestTimeoutMs: 500, onDiagnostic,
    });
    const syncListener = vi.fn();
    const stateListener = vi.fn();
    guest.subscribeSynchronization(syncListener);
    guest.subscribe(stateListener);
    guest.requestSnapshot();
    const sendsBeforeDispose = h.sendReliable.mock.calls.length;
    guest.dispose();
    const diagnosticsAtDispose = onDiagnostic.mock.calls.length;
    const syncCallsAtDispose = syncListener.mock.calls.length;
    const stateCallsAtDispose = stateListener.mock.calls.length;
    vi.advanceTimersByTime(5_000);
    expect(h.sendReliable).toHaveBeenCalledTimes(sendsBeforeDispose);
    expect(onDiagnostic).toHaveBeenCalledTimes(diagnosticsAtDispose);
    expect(syncListener).toHaveBeenCalledTimes(syncCallsAtDispose);
    expect(stateListener).toHaveBeenCalledTimes(stateCallsAtDispose);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cleans up transport and state listeners on dispose', () => {
    const h = createTransport();
    const session = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner'), localPlayerId: 'owner', transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction, isState, validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
    });
    const listener = vi.fn();
    session.subscribe(listener);
    session.dispose();
    h.emit(makeEnvelope('SESSION_ACTION', { amount: 1 }));
    expect(listener).not.toHaveBeenCalled();
    expect(session.getSnapshot()).toEqual(makeSnapshot('owner'));
  });

  it('ignores and diagnoses duplicate and out-of-order actions from the same peer', () => {
    const h = createTransport();
    const onDiagnostic = vi.fn();
    const owner = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner'),
      localPlayerId: 'owner',
      transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction,
      isState,
      validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
      onDiagnostic,
    });

    const first = { ...makeEnvelope('SESSION_ACTION', { amount: 2 }, 'guest'), sequence: 4 };
    h.emit(first);
    h.emit(first);
    h.emit({ ...makeEnvelope('SESSION_ACTION', { amount: 100 }, 'guest'), sequence: 3 });
    h.emit({ ...makeEnvelope('SESSION_ACTION', { amount: 3 }, 'guest'), sequence: 5 });

    expect(owner.getSnapshot().state.count).toBe(5);
    expect(owner.getSnapshot().revision).toBe(2);
    expect(onDiagnostic).toHaveBeenCalledTimes(2);
    expect(onDiagnostic).toHaveBeenCalledWith({
      code: 'session.message_rejected',
      level: 'warning',
      details: { reason: 'stale_sequence', messageType: 'SESSION_ACTION' },
    });
    owner.dispose();
  });

  it('keeps the recovered snapshot baseline when delayed duplicate or older snapshots arrive', () => {
    const h = createTransport();
    const guest = createAuthoritativeSession<State, Action>({
      initialSnapshot: makeSnapshot('owner', 2),
      localPlayerId: 'guest',
      transport: h.transport,
      isAuthorizedParticipant: authorizeEveryone,
      isAction,
      isState,
      validateAction: () => true,
      reduce: (state, action) => ({ count: state.count + action.amount }),
    });

    expect(guest.requestSnapshot()).toBe(true);
    const recovered = {
      ...makeEnvelope('SESSION_SNAPSHOT', { ...makeSnapshot('owner', 5), state: { count: 8 } }, 'owner'),
      sequence: 10,
    };
    h.emit(recovered);
    h.emit(recovered);
    h.emit({
      ...makeEnvelope('SESSION_SNAPSHOT', { ...makeSnapshot('owner', 4), state: { count: 7 } }, 'owner'),
      sequence: 9,
    });

    expect(guest.isSynchronized()).toBe(true);
    expect(guest.getSnapshot()).toEqual({
      ...makeSnapshot('owner', 5),
      state: { count: 8 },
    });
    guest.dispose();
  });
});
