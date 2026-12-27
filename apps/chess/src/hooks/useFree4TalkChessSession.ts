import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getFree4TalkGameAssignment,
  type Free4TalkHostEvent,
  type Free4TalkHostSessionSnapshot,
} from '@free4talk/free4talk-bridge';
import {
  createAuthoritativeSession,
  createFree4TalkTransport,
  createMultiplayerDiagnosticReporter,
  createRoomBootstrapRequest,
  createRoomSessionId,
  parseRoomBootstrapResponse,
  type MultiplayerDiagnostic,
  type MultiplayerSession,
  type SessionSnapshot,
} from '@free4talk/multiplayer';
import {
  createChessMultiplayerState,
  isChessMultiplayerAction,
  isChessMultiplayerParticipant,
  isChessMultiplayerState,
  reduceChessMultiplayerState,
  validateChessMultiplayerAction,
  type ChessMultiplayerAction,
  type ChessMultiplayerState,
} from '@free4talk/chess/multiplayer';
import { createChessBootstrapLifecycle } from '../bootstrap-lifecycle';

const bootstrapKind = 'FREE4TALK_CHESS_ROOM_BOOTSTRAP_V1';
const bootstrapRetryMs = 1_500;
const bootstrapMaxAttempts = 10;

interface ChessBridge {
  sendTcpMessage(to: string | readonly string[], data: unknown): boolean;
  sendUdpMessage(to: string | readonly string[], data: unknown): boolean;
  subscribe(handler: (event: Free4TalkHostEvent) => void): () => void;
}

interface SessionView {
  readonly snapshot: SessionSnapshot<ChessMultiplayerState>;
  readonly session: MultiplayerSession<ChessMultiplayerState, ChessMultiplayerAction> & {
    dispose(): void;
  };
  readonly assignmentKey: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function bootstrapAssignmentKey(
  host: Free4TalkHostSessionSnapshot,
  participants: string,
): string {
  return JSON.stringify([
    host.connected,
    host.ready,
    host.me?.id ?? null,
    host.me?.role ?? null,
    participants,
  ]);
}

export function useFree4TalkChessSession(bridge: ChessBridge, host: Free4TalkHostSessionSnapshot) {
  const [view, setView] = useState<SessionView | null>(null);
  const [isSynchronizing, setIsSynchronizing] = useState(false);
  const [isBootstrapping, setIsBootstrapping] = useState(false);
  const [bootstrapFailed, setBootstrapFailed] = useState(false);
  const [bootstrapRetryToken, setBootstrapRetryToken] = useState(0);
  const diagnosticReporter = useMemo(() => createMultiplayerDiagnosticReporter(), []);
  const [diagnostics, setDiagnostics] = useState<readonly MultiplayerDiagnostic[]>([]);

  useEffect(() => diagnosticReporter.subscribe(setDiagnostics), [diagnosticReporter]);

  const participantKey = useMemo(
    () => JSON.stringify(
      host.participants
        .map(({ id, role }) => [id, role] as const)
        .sort(([leftId, leftRole], [rightId, rightRole]) =>
          leftId.localeCompare(rightId) || leftRole.localeCompare(rightRole)),
    ),
    [host.participants],
  );
  const assignment = useMemo(
    () => host.connected && host.ready ? getFree4TalkGameAssignment(host) : null,
    [host.connected, host.ready, host.me?.id, host.me?.role, participantKey],
  );
  const assignmentKey = bootstrapAssignmentKey(host, participantKey);

  useEffect(() => {
    setView(null);
    setIsSynchronizing(false);
    setIsBootstrapping(false);
    setBootstrapFailed(false);
    if (!assignment) return;

    const { owner, guest, local } = assignment;
    const participants = [owner.id, guest.id] as const;
    const isOwner = local.id === owner.id;
    const lifecycle = createChessBootstrapLifecycle();
    let createdSession: SessionView['session'] | null = null;
    let unsubscribeSession: (() => void) | null = null;
    let unsubscribeSynchronization: (() => void) | null = null;
    let unsubscribeBootstrap: (() => void) | null = null;
    let bootstrapTimer: ReturnType<typeof globalThis.setInterval> | null = null;
    let actionTimer: ReturnType<typeof globalThis.setTimeout> | null = null;

    const clearBootstrapTimer = () => {
      if (bootstrapTimer !== null) globalThis.clearInterval(bootstrapTimer);
      bootstrapTimer = null;
    };

    const sendBootstrap = (to: string, data: unknown, reason: string): boolean => {
      try {
        if (bridge.sendTcpMessage(to, data)) return true;
      } catch {
        diagnosticReporter.report({
          code: 'transport.send_failed',
          level: 'error',
          details: { reason },
        });
        return false;
      }
      diagnosticReporter.report({
        code: 'transport.send_failed',
        level: 'warning',
        details: { reason },
      });
      return false;
    };

    const createSession = (sessionId: string) => {
      if (!lifecycle.isActive() || createdSession) return;
      const transport = createFree4TalkTransport({
        bridge,
        localPlayerId: local.id,
        getRecipients: () => participants.filter((id) => id !== local.id),
        onDiagnostic: diagnosticReporter.report,
      });
      const session = createAuthoritativeSession({
        initialSnapshot: {
          sessionId,
          revision: 0,
          ownerId: owner.id,
          state: createChessMultiplayerState(owner.id, guest.id),
        },
        localPlayerId: local.id,
        transport,
        isAction: isChessMultiplayerAction,
        isState: isChessMultiplayerState,
        isAuthorizedParticipant: isChessMultiplayerParticipant,
        validateAction: validateChessMultiplayerAction,
        reduce: reduceChessMultiplayerState,
        onDiagnostic: diagnosticReporter.report,
      });
      createdSession = session;
      clearBootstrapTimer();
      setIsBootstrapping(false);
      setBootstrapFailed(false);
      setView({ snapshot: session.getSnapshot(), session, assignmentKey });
      setIsSynchronizing(session.isSynchronizing());
      unsubscribeSynchronization = session.subscribeSynchronization((synchronizing) => {
        if (lifecycle.isActive()) setIsSynchronizing(synchronizing);
      });
      unsubscribeSession = session.subscribe((snapshot) => {
        if (!lifecycle.isActive()) return;
        setView((current) => current?.session === session
          ? { snapshot, session, assignmentKey }
          : current);
        if (!isOwner) return;
        if (actionTimer !== null) globalThis.clearTimeout(actionTimer);
        actionTimer = null;
        const state = snapshot.state;
        let deadline: number | null = null;
        let action: ChessMultiplayerAction | null = null;
        if (state.phase === 'challenge-pending' && state.challengeExpiresAtMs !== null) {
          deadline = state.challengeExpiresAtMs;
          action = { type: 'EXPIRE_CHALLENGE' };
        } else if (state.phase === 'playing' && state.turnStartedAtMs !== null) {
          const activeClock = state.game.turn === 'w' ? state.whiteMs : state.blackMs;
          deadline = state.turnStartedAtMs + activeClock;
          action = { type: 'CLOCK_EXPIRED' };
        }
        if (deadline === null || action === null) return;
        const delay = Math.max(0, deadline - Date.now()) + 10;
        actionTimer = globalThis.setTimeout(() => {
          actionTimer = null;
          if (lifecycle.isActive()) session.dispatch(action);
        }, delay);
      });
      if (!isOwner) session.requestSnapshot();
    };

    if (isOwner) {
      const sessionId = createRoomSessionId('chess', owner.id);
      unsubscribeBootstrap = bridge.subscribe((event) => {
        if (!lifecycle.isActive() || event.cmd !== 'MESSAGE' ||
          event.from !== guest.id || !isRecord(event.data)) return;
        const request = event.data;
        if (request.kind !== bootstrapKind ||
          request.type !== 'REQUEST' ||
          request.ownerId !== owner.id ||
          request.guestId !== guest.id ||
          typeof request.requestId !== 'string' ||
          !request.requestId.trim()) return;
        sendBootstrap(guest.id, {
          kind: bootstrapKind,
          type: 'RESPONSE',
          requestId: request.requestId,
          ownerId: owner.id,
          guestId: guest.id,
          sessionId,
        }, 'bootstrap_response');
      });
      createSession(sessionId);
    } else {
      setIsBootstrapping(true);
      const requestId = createRoomSessionId('chess', `bootstrap:${guest.id}`);
      const request = createRoomBootstrapRequest(
        'chess',
        requestId,
        owner.id,
        guest.id,
        bootstrapKind,
      );
      const sendRequest = () => sendBootstrap(owner.id, request, 'bootstrap_request');
      unsubscribeBootstrap = bridge.subscribe((event) => {
        if (!lifecycle.isActive() || event.cmd !== 'MESSAGE' || event.from !== owner.id) return;
        if (!isRecord(event.data) || event.data.kind !== bootstrapKind) return;
        const response = parseRoomBootstrapResponse(
          event.data,
          'chess',
          requestId,
          owner.id,
          guest.id,
          bootstrapKind,
        );
        if (!response) {
          diagnosticReporter.report({
            code: 'session.message_rejected',
            level: 'warning',
            details: { reason: 'invalid_bootstrap_response' },
          });
          return;
        }
        clearBootstrapTimer();
        createSession(response.sessionId);
      });
      sendRequest();
      let attempts = 1;
      bootstrapTimer = globalThis.setInterval(() => {
        if (!lifecycle.isActive() || createdSession) {
          clearBootstrapTimer();
          return;
        }
        if (attempts >= bootstrapMaxAttempts) {
          clearBootstrapTimer();
          setIsBootstrapping(false);
          setBootstrapFailed(true);
          diagnosticReporter.report({
            code: 'room.bootstrap_timeout',
            level: 'error',
            details: { attempts },
          });
          return;
        }
        attempts += 1;
        diagnosticReporter.report({
          code: 'room.bootstrap_retry',
          level: 'warning',
          details: { attempt: attempts },
        });
        sendRequest();
      }, bootstrapRetryMs);
    }

    return () => {
      lifecycle.deactivate();
      clearBootstrapTimer();
      if (actionTimer !== null) globalThis.clearTimeout(actionTimer);
      setIsBootstrapping(false);
      unsubscribeBootstrap?.();
      unsubscribeSession?.();
      unsubscribeSynchronization?.();
      createdSession?.dispose();
    };
  }, [assignment, assignmentKey, bootstrapRetryToken, bridge, diagnosticReporter]);

  const activeView = assignment && view?.assignmentKey === assignmentKey ? view : null;
  const dispatch = useCallback((action: ChessMultiplayerAction) => {
    if (!activeView?.session.isSynchronized()) return;
    activeView.session.dispatch(action);
  }, [activeView?.session]);
  const retryBootstrap = useCallback(() => {
    if (!assignment || !bootstrapFailed) return;
    setBootstrapFailed(false);
    setBootstrapRetryToken((current) => current + 1);
  }, [assignment, bootstrapFailed]);
  const retrySynchronization = useCallback(
    () => activeView?.session.requestSnapshot() ?? false,
    [activeView?.session],
  );

  return {
    assignment,
    snapshot: activeView?.snapshot ?? null,
    dispatch,
    isReady: activeView !== null && activeView.session.isSynchronized(),
    isSynchronizing: activeView !== null && isSynchronizing,
    isBootstrapping: assignment !== null && isBootstrapping,
    bootstrapFailed: assignment !== null && bootstrapFailed,
    retrySynchronization,
    retryBootstrap,
    diagnostics,
    clearDiagnostics: diagnosticReporter.clear,
  };
}
