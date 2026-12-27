import { useCallback, useEffect, useMemo, useState } from 'react';
import { sendBootstrapMessage } from '../bootstrap-transport';
import { createBootstrapLifecycle } from '../bootstrap-lifecycle';
import { getFree4TalkGameAssignment, type Free4TalkHostEvent, type Free4TalkHostSessionSnapshot } from '@free4talk/free4talk-bridge';
import {
  createAuthoritativeSession,
  createFree4TalkTransport,
  createTicTacToeBootstrapRequest,
  createTicTacToeRoomSessionId,
  parseTicTacToeBootstrapResponse,
  TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND,
  type MultiplayerSession,
  type SessionSnapshot,
  createMultiplayerDiagnosticReporter,
  type MultiplayerDiagnostic,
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

type Bridge = {
  sendTcpMessage: (to: string | readonly string[], data: unknown) => boolean;
  sendUdpMessage: (to: string | readonly string[], data: unknown) => boolean;
  subscribe: (handler: (event: Free4TalkHostEvent) => void) => () => void;
};

interface SessionView {
  readonly snapshot: SessionSnapshot<TicTacToeMultiplayerState>;
  readonly session: MultiplayerSession<TicTacToeMultiplayerState, TicTacToeMultiplayerAction>;
  readonly assignmentKey: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function useFree4TalkTicTacToeSession(
  bridge: Bridge,
  host: Free4TalkHostSessionSnapshot,
) {
  const [view, setView] = useState<SessionView | null>(null);
  const [isSynchronizing, setIsSynchronizing] = useState(false);
  const [isBootstrapping, setIsBootstrapping] = useState(false);
  const [bootstrapFailed, setBootstrapFailed] = useState(false);
  const [bootstrapRetryToken, setBootstrapRetryToken] = useState(0);
  const diagnosticReporter = useMemo(() => createMultiplayerDiagnosticReporter(), []);
  const [diagnostics, setDiagnostics] = useState<readonly MultiplayerDiagnostic[]>([]);

  useEffect(() => diagnosticReporter.subscribe(setDiagnostics), [diagnosticReporter]);
  const participantKey = useMemo(
    () => host.participants.map(({ id, role }) => `${id}:${role}`).sort().join('|'),
    [host.participants],
  );
  const assignment = useMemo(
    () => getFree4TalkGameAssignment(host),
    [host.connected, host.ready, host.me?.id, host.me?.role, participantKey],
  );
  const assignmentKey = `${host.connected}:${host.ready}:${host.me?.id ?? ''}:${host.me?.role ?? ''}:${participantKey}`;

  useEffect(() => {
    setView(null);
    setIsSynchronizing(false);
    setIsBootstrapping(false);
    setBootstrapFailed(false);
    const assignment = getFree4TalkGameAssignment(host);
    if (!assignment) {
      const participantCount = host.participants.length;
      const ownerCount = host.participants.filter((participant) => participant.role === 'OWNER').length;
      const guestCount = host.participants.filter((participant) => participant.role === 'GUEST').length;

      // Empty/one-player rosters are normal lifecycle states: initial join,
      // waiting for an opponent, rejoining, or OWNER departure. Only report
      // an invalid assignment once a populated roster is structurally impossible.
      const hasInvalidRoster = participantCount > 2 ||
        (participantCount === 2 && (ownerCount !== 1 || guestCount !== 1));

      if (host.connected && host.ready && host.me && hasInvalidRoster) {
        diagnosticReporter.report({
          code: 'room.assignment_invalid',
          level: 'warning',
          details: { participantCount },
        });
      }
      if (
        host.connected &&
        host.ready &&
        participantCount === 1 &&
        host.me?.role === 'GUEST' &&
        host.participants[0]?.role === 'GUEST'
      ) {
        diagnosticReporter.report({ code: 'room.owner_left', level: 'warning' });
      }
      return;
    }

    const { owner, guest, local } = assignment;

    const participants = [owner.id, guest.id] as const;
    const isOwner = local.id === owner.id;
    const lifecycle = createBootstrapLifecycle();
    let createdSession: ReturnType<typeof createAuthoritativeSession<TicTacToeMultiplayerState, TicTacToeMultiplayerAction>> | null = null;
    let unsubscribeSession: (() => void) | null = null;
    let unsubscribeSynchronization: (() => void) | null = null;
    let unsubscribeBootstrap: (() => void) | null = null;
    let bootstrapTimer: number | null = null;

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
          state: createTicTacToeMultiplayerState(owner.id, guest.id),
        },
        localPlayerId: local.id,
        transport,
        isAction: isTicTacToeMultiplayerAction,
        isState: isTicTacToeMultiplayerState,
        validateAction: validateTicTacToeMove,
        reduce: reduceTicTacToeMultiplayerState,
        isAuthorizedParticipant: isTicTacToeParticipant,
        onDiagnostic: diagnosticReporter.report,
      });
      createdSession = session;
      setIsBootstrapping(false);
      setBootstrapFailed(false);
      setView({ snapshot: session.getSnapshot(), session, assignmentKey });
      setIsSynchronizing(session.isSynchronizing());
      unsubscribeSynchronization = session.subscribeSynchronization(setIsSynchronizing);
      unsubscribeSession = session.subscribe((snapshot) => {
        setView((current) => current?.session === session ? { snapshot, session, assignmentKey } : current);
      });
      if (!isOwner) session.requestSnapshot();
    };

    if (isOwner) {
      // The OWNER creates a fresh generation for every host lifecycle. Guests learn
      // it through an authenticated, request/response handshake before joining.
      const sessionId = createTicTacToeRoomSessionId(owner.id);
      unsubscribeBootstrap = bridge.subscribe((event) => {
        // A callback already queued by the host bridge may run after cleanup.
        // Never answer bootstrap requests for a room generation that is no longer active.
        if (!lifecycle.isActive() || event.cmd !== 'MESSAGE' || event.from !== guest.id || !isRecord(event.data)) return;
        const request = event.data;
        if (
          request.kind !== TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND ||
          request.type !== 'REQUEST' ||
          request.ownerId !== owner.id ||
          request.guestId !== guest.id ||
          typeof request.requestId !== 'string' ||
          !request.requestId.trim()
        ) return;
        sendBootstrapMessage(
          () => bridge.sendTcpMessage(guest.id, {
            kind: TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND,
            type: 'RESPONSE',
            requestId: request.requestId,
            ownerId: owner.id,
            guestId: guest.id,
            sessionId,
          }),
          () => diagnosticReporter.report({
            code: 'transport.send_failed',
            level: 'warning',
            details: { reason: 'bootstrap_response' },
          }),
        );
      });
      createSession(sessionId);
    } else {
      setIsBootstrapping(true);
      // A nonce binds the response to this exact guest lifecycle, so delayed
      // bootstrap messages from a previous room cannot initialize this session.
      const requestId = createTicTacToeRoomSessionId('bootstrap-request');
      const request = createTicTacToeBootstrapRequest(requestId, owner.id, guest.id);
      const sendRequest = () => sendBootstrapMessage(
        () => bridge.sendTcpMessage(owner.id, request),
        () => diagnosticReporter.report({
          code: 'transport.send_failed',
          level: 'warning',
          details: { reason: 'bootstrap_request' },
        }),
      );
      unsubscribeBootstrap = bridge.subscribe((event) => {
        // Unsubscription cannot cancel callbacks already queued by the host bridge.
        // The active guard prevents delayed responses from reviving a departed room.
        if (!lifecycle.isActive() || event.cmd !== 'MESSAGE' || event.from !== owner.id) return;
        if (isRecord(event.data) && event.data.kind === TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND) {
          const response = parseTicTacToeBootstrapResponse(
            event.data,
            requestId,
            owner.id,
            guest.id,
          );
          if (!response) {
            diagnosticReporter.report({ code: 'session.message_rejected', level: 'warning', details: { reason: 'invalid_bootstrap_response' } });
            return;
          }
          if (bootstrapTimer !== null) window.clearInterval(bootstrapTimer);
          bootstrapTimer = null;
          createSession(response.sessionId);
        }
      });
      sendRequest();
      let attempts = 1;
      bootstrapTimer = window.setInterval(() => {
        if (!lifecycle.isActive() || createdSession) {
          if (bootstrapTimer !== null) window.clearInterval(bootstrapTimer);
          bootstrapTimer = null;
          return;
        }
        if (attempts >= 10) {
          if (bootstrapTimer !== null) window.clearInterval(bootstrapTimer);
          bootstrapTimer = null;
          setIsBootstrapping(false);
          setBootstrapFailed(true);
          diagnosticReporter.report({ code: 'room.bootstrap_timeout', level: 'error', details: { attempts } });
          return;
        }
        attempts += 1;
        diagnosticReporter.report({ code: 'room.bootstrap_retry', level: 'warning', details: { attempt: attempts } });
        sendRequest();
      }, 1_500);
    }

    return () => {
      lifecycle.deactivate();
      if (bootstrapTimer !== null) window.clearInterval(bootstrapTimer);
      setIsBootstrapping(false);
      unsubscribeBootstrap?.();
      unsubscribeSession?.();
      unsubscribeSynchronization?.();
      createdSession?.dispose();
    };
  }, [bridge, assignment, assignmentKey, bootstrapRetryToken, diagnosticReporter, host.connected, host.ready, host.participants.length]);

  // Hide an old session synchronously during render, before the replacement
  // effect runs. This prevents one stale frame from exposing the old player's
  // board or allowing actions after a roster/role transition.
  const activeView = assignment && view?.assignmentKey === assignmentKey ? view : null;
  const dispatch = useCallback((action: TicTacToeMultiplayerAction) => {
    activeView?.session.dispatch(action);
  }, [activeView?.session]);

  const retryBootstrap = useCallback(() => {
    if (!assignment || !bootstrapFailed) return;
    setBootstrapFailed(false);
    setBootstrapRetryToken((current) => current + 1);
  }, [assignment, bootstrapFailed]);

  return {
    snapshot: activeView?.snapshot ?? null,
    dispatch,
    retrySynchronization: () => activeView?.session.requestSnapshot() ?? false,
    isReady: activeView !== null && activeView.session.isSynchronized(),
    isSynchronizing: activeView !== null && isSynchronizing,
    isBootstrapping: assignment !== null && isBootstrapping,
    bootstrapFailed: assignment !== null && bootstrapFailed,
    retryBootstrap,
    diagnostics,
    clearDiagnostics: diagnosticReporter.clear,
  };
}
