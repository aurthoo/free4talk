import type { PlayerId } from '@free4talk/game-sdk';
import type { GameEnvelope, GameTransport, SessionSnapshot, MultiplayerSession } from './index';
import type { MultiplayerDiagnosticSink } from './diagnostics';

const ACTION_MESSAGE = 'SESSION_ACTION';
const SNAPSHOT_MESSAGE = 'SESSION_SNAPSHOT';
const SNAPSHOT_REQUEST_MESSAGE = 'SESSION_SNAPSHOT_REQUEST';

export interface AuthoritativeSessionOptions<TState, TAction> {
  readonly initialSnapshot: SessionSnapshot<TState>;
  readonly localPlayerId: PlayerId;
  readonly transport: GameTransport;
  readonly isAction: (value: unknown) => value is TAction;
  readonly isState: (value: unknown) => value is TState;
  readonly validateAction: (state: TState, action: TAction, senderId: PlayerId, nowMs: number) => boolean;
  readonly reduce: (state: TState, action: TAction, senderId: PlayerId, nowMs: number) => TState;
  /** True when the sender currently holds an assigned seat in the game state. */
  readonly isAuthorizedParticipant: (state: TState, senderId: PlayerId) => boolean;
  readonly now?: () => number;
  /** Delay between snapshot recovery attempts. Defaults to 3 seconds. */
  readonly snapshotRequestTimeoutMs?: number;
  /** Total request attempts, including the first send. Defaults to 3. */
  readonly snapshotRequestMaxAttempts?: number;
  readonly createMessageId?: (sequence: number) => string;
  readonly onDiagnostic?: MultiplayerDiagnosticSink;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseSnapshot<TState>(
  value: unknown,
  expectedSessionId: string,
  expectedOwnerId: PlayerId,
  isState: (value: unknown) => value is TState,
): SessionSnapshot<TState> | null {
  if (!isRecord(value)) return null;
  if (
    value.sessionId !== expectedSessionId ||
    !Number.isSafeInteger(value.revision) ||
    (value.revision as number) < 0 ||
    value.ownerId !== expectedOwnerId ||
    !Object.hasOwn(value, 'state') ||
    !isState(value.state)
  ) return null;

  return {
    sessionId: expectedSessionId,
    revision: value.revision as number,
    ownerId: expectedOwnerId,
    state: value.state as TState,
  };
}

/**
 * OWNER-authoritative coordinator. Non-owners submit actions to the current OWNER;
 * only the OWNER validates, reduces, and broadcasts new snapshots. OWNER departure
 * never triggers implicit ownership transfer.
 */
export function createAuthoritativeSession<TState, TAction>(
  options: AuthoritativeSessionOptions<TState, TAction>,
): MultiplayerSession<TState, TAction> & { dispose(): void } {
  let snapshot = options.initialSnapshot;
  let outgoingSequence = 0;
  let hasReceivedOwnerSnapshot = snapshot.ownerId === options.localPlayerId;
  let awaitingSnapshot = false;
  let disposed = false;
  let snapshotRequestAttempts = 0;
  let snapshotRequestTimer: ReturnType<typeof setTimeout> | null = null;
  const snapshotRequestTimeoutMs = Math.max(250, options.snapshotRequestTimeoutMs ?? 3_000);
  const snapshotRequestMaxAttempts = Math.max(1, Math.floor(options.snapshotRequestMaxAttempts ?? 3));
  const listeners = new Set<(next: SessionSnapshot<TState>) => void>();
  const synchronizationListeners = new Set<(synchronizing: boolean) => void>();
  const publishSynchronization = () => synchronizationListeners.forEach((listener) => listener(awaitingSnapshot));
  const lastSequenceBySender = new Map<PlayerId, number>();
  const now = options.now ?? Date.now;
  const createMessageId = options.createMessageId ??
    ((sequence: number) => `${options.localPlayerId}:${sequence}`);

  const createEnvelope = <TPayload,>(type: string, payload: TPayload): GameEnvelope<TPayload> => {
    outgoingSequence += 1;
    return {
      protocolVersion: 1,
      sessionId: snapshot.sessionId,
      messageId: createMessageId(outgoingSequence),
      sequence: outgoingSequence,
      senderId: options.localPlayerId,
      type,
      payload,
      sentAt: now(),
    };
  };

  const clearSnapshotRequestTimer = () => {
    if (snapshotRequestTimer !== null) clearTimeout(snapshotRequestTimer);
    snapshotRequestTimer = null;
  };

  const sendSnapshotRequest = () => {
    if (disposed) return false;
    try {
      return options.transport.sendReliable(
        createEnvelope(SNAPSHOT_REQUEST_MESSAGE, { knownRevision: snapshot.revision }),
        [snapshot.ownerId],
      );
    } catch {
      return false;
    }
  };

  const scheduleSnapshotRequestRetry = () => {
    clearSnapshotRequestTimer();
    snapshotRequestTimer = setTimeout(() => {
      snapshotRequestTimer = null;
      if (disposed || !awaitingSnapshot) return;
      if (snapshotRequestAttempts >= snapshotRequestMaxAttempts) {
        options.onDiagnostic?.({ code: 'session.snapshot_timeout', level: 'error', details: { attempts: snapshotRequestAttempts } });
        awaitingSnapshot = false;
        publishSynchronization();
        return;
      }
      if (!sendSnapshotRequest()) {
        if (disposed) return;
        options.onDiagnostic?.({ code: 'session.snapshot_retry', level: 'error', details: { reason: 'send_failed' } });
        awaitingSnapshot = false;
        publishSynchronization();
        return;
      }
      snapshotRequestAttempts += 1;
      options.onDiagnostic?.({ code: 'session.snapshot_retry', level: 'warning', details: { attempt: snapshotRequestAttempts } });
      scheduleSnapshotRequestRetry();
    }, snapshotRequestTimeoutMs);
  };

  const publish = (next: SessionSnapshot<TState>) => {
    snapshot = next;
    listeners.forEach((listener) => listener(snapshot));
  };

  const broadcastSnapshot = () => {
    try {
      if (!options.transport.sendReliable(createEnvelope(SNAPSHOT_MESSAGE, snapshot))) {
        options.onDiagnostic?.({ code: 'transport.send_failed', level: 'warning', details: { reason: 'snapshot_broadcast' } });
      }
    } catch {
      options.onDiagnostic?.({ code: 'transport.send_failed', level: 'warning', details: { reason: 'snapshot_broadcast' } });
    }
  };

  const applyAction = (action: TAction, senderId: PlayerId): boolean => {
    if (disposed || snapshot.ownerId !== options.localPlayerId) return false;
    const actionTime = now();
    if (!options.validateAction(snapshot.state, action, senderId, actionTime)) {
      options.onDiagnostic?.({ code: 'session.action_rejected', level: 'warning', details: { reason: 'validation_failed' } });
      return false;
    }
    const next: SessionSnapshot<TState> = {
      sessionId: snapshot.sessionId,
      revision: snapshot.revision + 1,
      ownerId: snapshot.ownerId,
      state: options.reduce(snapshot.state, action, senderId, actionTime),
    };
    publish(next);
    broadcastSnapshot();
    return true;
  };

  const unsubscribe = options.transport.subscribe((message) => {
    if (disposed) return;
    if (message.sessionId !== snapshot.sessionId) return;
    if (!message.messageId.trim() || !message.senderId.trim() ||
      !Number.isSafeInteger(message.sequence) || message.sequence < 0) {
      options.onDiagnostic?.({ code: 'session.message_rejected', level: 'warning', details: { reason: 'invalid_metadata' } });
      return;
    }
    const lastSequence = lastSequenceBySender.get(message.senderId) ?? -1;
    const isRecoveryResponse = message.type === SNAPSHOT_MESSAGE && awaitingSnapshot;
    if (message.type !== SNAPSHOT_REQUEST_MESSAGE && !isRecoveryResponse && message.sequence <= lastSequence) {
      options.onDiagnostic?.({
        code: 'session.message_rejected',
        level: 'warning',
        details: { reason: 'stale_sequence', messageType: message.type },
      });
      return;
    }
    if (message.type === SNAPSHOT_REQUEST_MESSAGE) {
      if (snapshot.ownerId !== options.localPlayerId || !isRecord(message.payload) ||
        !Number.isSafeInteger(message.payload.knownRevision) ||
        (message.payload.knownRevision as number) < 0 || message.senderId === options.localPlayerId) return;
      if (!options.isAuthorizedParticipant(snapshot.state, message.senderId)) {
        options.onDiagnostic?.({
          code: 'session.message_rejected',
          level: 'warning',
          details: { reason: 'unauthorized_sender', messageType: message.type },
        });
        return;
      }
      // A reconnecting participant may restart its local sequence counter.
      lastSequenceBySender.set(message.senderId, message.sequence);
      try {
        const sent = options.transport.sendReliable(
          createEnvelope(SNAPSHOT_MESSAGE, snapshot),
          [message.senderId],
        );
        if (!sent) {
          options.onDiagnostic?.({ code: 'transport.send_failed', level: 'warning', details: { reason: 'snapshot_response' } });
        }
      } catch {
        options.onDiagnostic?.({ code: 'transport.send_failed', level: 'warning', details: { reason: 'snapshot_response' } });
      }
      return;
    }
    if (message.sequence > lastSequence) lastSequenceBySender.set(message.senderId, message.sequence);
    if (message.type === ACTION_MESSAGE) {
      if (snapshot.ownerId !== options.localPlayerId || !options.isAction(message.payload)) return;
      applyAction(message.payload, message.senderId);
      return;
    }
    if (message.type !== SNAPSHOT_MESSAGE || message.senderId !== snapshot.ownerId) {
      if (message.type === SNAPSHOT_MESSAGE) options.onDiagnostic?.({ code: 'session.snapshot_rejected', level: 'warning', details: { reason: 'unauthorized_sender' } });
      return;
    }
    const next = parseSnapshot<TState>(message.payload, snapshot.sessionId, snapshot.ownerId, options.isState);
    if (!next || next.revision < snapshot.revision || (!awaitingSnapshot && next.revision <= snapshot.revision)) {
      options.onDiagnostic?.({ code: 'session.snapshot_rejected', level: 'warning', details: { reason: next ? 'stale_revision' : 'invalid_payload' } });
      return;
    }
    if (awaitingSnapshot) lastSequenceBySender.set(message.senderId, message.sequence);
    awaitingSnapshot = false;
    publishSynchronization();
    snapshotRequestAttempts = 0;
    clearSnapshotRequestTimer();
    hasReceivedOwnerSnapshot = true;
    options.onDiagnostic?.({ code: 'session.snapshot_received', level: 'info', details: { revision: next.revision } });
    publish(next);
  });

  return {
    getSnapshot() {
      return snapshot;
    },
    requestSnapshot() {
      if (disposed) return false;
      if (snapshot.ownerId === options.localPlayerId) {
        hasReceivedOwnerSnapshot = true;
        return true;
      }
      if (awaitingSnapshot) return true;
      awaitingSnapshot = true;
      options.onDiagnostic?.({ code: 'session.snapshot_requested', level: 'info', details: { attempt: 1, knownRevision: snapshot.revision } });
      publishSynchronization();
      snapshotRequestAttempts = 1;
      const sent = sendSnapshotRequest();
      if (!sent) {
        options.onDiagnostic?.({ code: 'session.snapshot_retry', level: 'error', details: { reason: 'initial_send_failed' } });
        awaitingSnapshot = false;
        publishSynchronization();
        snapshotRequestAttempts = 0;
        return false;
      }
      scheduleSnapshotRequestRetry();
      return true;
    },
    isSynchronized() {
      return hasReceivedOwnerSnapshot;
    },
    isSynchronizing() {
      return awaitingSnapshot;
    },
    dispatch(action: TAction) {
      if (disposed || !options.isAction(action)) return;
      if (snapshot.ownerId === options.localPlayerId) {
        applyAction(action, options.localPlayerId);
        return;
      }
      try {
        if (!options.transport.sendReliable(createEnvelope(ACTION_MESSAGE, action), [snapshot.ownerId])) {
          options.onDiagnostic?.({ code: 'transport.send_failed', level: 'warning', details: { reason: 'action_dispatch' } });
        }
      } catch {
        options.onDiagnostic?.({ code: 'transport.send_failed', level: 'warning', details: { reason: 'action_dispatch' } });
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    subscribeSynchronization(listener) {
      synchronizationListeners.add(listener);
      return () => synchronizationListeners.delete(listener);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      options.onDiagnostic?.({ code: 'session.disposed', level: 'info' });
      unsubscribe();
      clearSnapshotRequestTimer();
      awaitingSnapshot = false;
      publishSynchronization();
      listeners.clear();
      synchronizationListeners.clear();
      lastSequenceBySender.clear();
    },
  };
}
