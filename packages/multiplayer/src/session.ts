import type { PlayerId } from '@free4talk/game-sdk';
import type { GameEnvelope, GameTransport, SessionSnapshot, MultiplayerSession } from './index';

const ACTION_MESSAGE = 'SESSION_ACTION';
const SNAPSHOT_MESSAGE = 'SESSION_SNAPSHOT';
const SNAPSHOT_REQUEST_MESSAGE = 'SESSION_SNAPSHOT_REQUEST';

export interface AuthoritativeSessionOptions<TState, TAction> {
  readonly initialSnapshot: SessionSnapshot<TState>;
  readonly localPlayerId: PlayerId;
  readonly transport: GameTransport;
  readonly isAction: (value: unknown) => value is TAction;
  readonly isState: (value: unknown) => value is TState;
  readonly validateAction: (state: TState, action: TAction, senderId: PlayerId) => boolean;
  readonly reduce: (state: TState, action: TAction, senderId: PlayerId) => TState;
  readonly now?: () => number;
  readonly createMessageId?: (sequence: number) => string;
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
  const listeners = new Set<(next: SessionSnapshot<TState>) => void>();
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

  const publish = (next: SessionSnapshot<TState>) => {
    snapshot = next;
    listeners.forEach((listener) => listener(snapshot));
  };

  const broadcastSnapshot = () => {
    options.transport.sendReliable(createEnvelope(SNAPSHOT_MESSAGE, snapshot));
  };

  const applyAction = (action: TAction, senderId: PlayerId): boolean => {
    if (snapshot.ownerId !== options.localPlayerId) return false;
    if (!options.validateAction(snapshot.state, action, senderId)) return false;
    const next: SessionSnapshot<TState> = {
      sessionId: snapshot.sessionId,
      revision: snapshot.revision + 1,
      ownerId: snapshot.ownerId,
      state: options.reduce(snapshot.state, action, senderId),
    };
    publish(next);
    broadcastSnapshot();
    return true;
  };

  const unsubscribe = options.transport.subscribe((message) => {
    if (message.sessionId !== snapshot.sessionId) return;
    if (!message.messageId.trim() || !message.senderId.trim() ||
      !Number.isSafeInteger(message.sequence) || message.sequence < 0) return;
    const lastSequence = lastSequenceBySender.get(message.senderId) ?? -1;
    const isRecoveryResponse = message.type === SNAPSHOT_MESSAGE && awaitingSnapshot;
    if (message.type !== SNAPSHOT_REQUEST_MESSAGE && !isRecoveryResponse && message.sequence <= lastSequence) return;
    if (message.type === SNAPSHOT_REQUEST_MESSAGE) {
      if (snapshot.ownerId !== options.localPlayerId || !isRecord(message.payload) ||
        !Number.isSafeInteger(message.payload.knownRevision) ||
        (message.payload.knownRevision as number) < 0 || message.senderId === options.localPlayerId) return;
      // A reconnecting participant may restart its local sequence counter.
      lastSequenceBySender.set(message.senderId, message.sequence);
      options.transport.sendReliable(
        createEnvelope(SNAPSHOT_MESSAGE, snapshot),
        [message.senderId],
      );
      return;
    }
    if (message.sequence > lastSequence) lastSequenceBySender.set(message.senderId, message.sequence);
    if (message.type === ACTION_MESSAGE) {
      if (snapshot.ownerId !== options.localPlayerId || !options.isAction(message.payload)) return;
      applyAction(message.payload, message.senderId);
      return;
    }
    if (message.type !== SNAPSHOT_MESSAGE || message.senderId !== snapshot.ownerId) return;
    const next = parseSnapshot<TState>(message.payload, snapshot.sessionId, snapshot.ownerId, options.isState);
    if (!next || (!awaitingSnapshot && next.revision <= snapshot.revision)) return;
    if (awaitingSnapshot) lastSequenceBySender.set(message.senderId, message.sequence);
    awaitingSnapshot = false;
    hasReceivedOwnerSnapshot = true;
    publish(next);
  });

  return {
    getSnapshot() {
      return snapshot;
    },
    requestSnapshot() {
      if (snapshot.ownerId === options.localPlayerId) {
        hasReceivedOwnerSnapshot = true;
        return true;
      }
      awaitingSnapshot = true;
      const sent = options.transport.sendReliable(
        createEnvelope(SNAPSHOT_REQUEST_MESSAGE, { knownRevision: snapshot.revision }),
        [snapshot.ownerId],
      );
      if (!sent) awaitingSnapshot = false;
      return sent;
    },
    isSynchronized() {
      return hasReceivedOwnerSnapshot;
    },
    dispatch(action: TAction) {
      if (!options.isAction(action)) return;
      if (snapshot.ownerId === options.localPlayerId) {
        applyAction(action, options.localPlayerId);
        return;
      }
      options.transport.sendReliable(createEnvelope(ACTION_MESSAGE, action), [snapshot.ownerId]);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      unsubscribe();
      listeners.clear();
      lastSequenceBySender.clear();
    },
  };
}
