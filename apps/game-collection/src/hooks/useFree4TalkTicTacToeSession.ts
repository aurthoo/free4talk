import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Free4TalkHostEvent, Free4TalkHostSessionSnapshot } from '@free4talk/free4talk-bridge';
import {
  createAuthoritativeSession,
  createFree4TalkTransport,
  createTicTacToeBootstrapRequest,
  createTicTacToeRoomSessionId,
  parseTicTacToeBootstrapResponse,
  TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND,
  type MultiplayerSession,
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

type Bridge = {
  sendTcpMessage: (to: string | readonly string[], data: unknown) => boolean;
  sendUdpMessage: (to: string | readonly string[], data: unknown) => boolean;
  subscribe: (handler: (event: Free4TalkHostEvent) => void) => () => void;
};

interface SessionView {
  readonly snapshot: SessionSnapshot<TicTacToeMultiplayerState>;
  readonly session: MultiplayerSession<TicTacToeMultiplayerState, TicTacToeMultiplayerAction>;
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
  const participantKey = useMemo(
    () => host.participants.map(({ id, role }) => `${id}:${role}`).sort().join('|'),
    [host.participants],
  );

  useEffect(() => {
    setView(null);
    setIsSynchronizing(false);
    setIsBootstrapping(false);
    if (!host.connected || !host.ready || !host.me) return;

    const owner = host.participants.find((participant) => participant.role === 'OWNER');
    const guest = host.participants.find((participant) => participant.role === 'GUEST');
    const local = host.me;
    const meIsAssignedParticipant = host.participants.some(
      (participant) => participant.id === local.id && participant.role === local.role,
    );
    if (!owner || !guest || owner.id === guest.id || host.participants.length !== 2 || !meIsAssignedParticipant) return;

    const participants = [owner.id, guest.id] as const;
    const isOwner = local.id === owner.id;
    let active = true;
    let createdSession: ReturnType<typeof createAuthoritativeSession<TicTacToeMultiplayerState, TicTacToeMultiplayerAction>> | null = null;
    let unsubscribeSession: (() => void) | null = null;
    let unsubscribeSynchronization: (() => void) | null = null;
    let unsubscribeBootstrap: (() => void) | null = null;
    let bootstrapTimer: ReturnType<typeof window.setInterval> | null = null;

    const createSession = (sessionId: string) => {
      if (!active || createdSession) return;
      const transport = createFree4TalkTransport({
        bridge,
        localPlayerId: local.id,
        getRecipients: () => participants.filter((id) => id !== local.id),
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
      });
      createdSession = session;
      setIsBootstrapping(false);
      setView({ snapshot: session.getSnapshot(), session });
      setIsSynchronizing(session.isSynchronizing());
      unsubscribeSynchronization = session.subscribeSynchronization(setIsSynchronizing);
      unsubscribeSession = session.subscribe((snapshot) => {
        setView((current) => current?.session === session ? { snapshot, session } : current);
      });
      if (!isOwner) session.requestSnapshot();
    };

    if (isOwner) {
      // The OWNER creates a fresh generation for every host lifecycle. Guests learn
      // it through an authenticated, request/response handshake before joining.
      const sessionId = createTicTacToeRoomSessionId(owner.id);
      unsubscribeBootstrap = bridge.subscribe((event) => {
        if (event.cmd !== 'MESSAGE' || event.from !== guest.id || !isRecord(event.data)) return;
        const request = event.data;
        if (
          request.kind !== TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND ||
          request.type !== 'REQUEST' ||
          request.ownerId !== owner.id ||
          request.guestId !== guest.id ||
          typeof request.requestId !== 'string' ||
          !request.requestId.trim()
        ) return;
        bridge.sendTcpMessage(guest.id, {
          kind: TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND,
          type: 'RESPONSE',
          requestId: request.requestId,
          ownerId: owner.id,
          guestId: guest.id,
          sessionId,
        });
      });
      createSession(sessionId);
    } else {
      setIsBootstrapping(true);
      // A nonce binds the response to this exact guest lifecycle, so delayed
      // bootstrap messages from a previous room cannot initialize this session.
      const requestId = createTicTacToeRoomSessionId('bootstrap-request');
      const request = createTicTacToeBootstrapRequest(requestId, owner.id, guest.id);
      const sendRequest = () => bridge.sendTcpMessage(owner.id, request);
      unsubscribeBootstrap = bridge.subscribe((event) => {
        if (event.cmd !== 'MESSAGE' || event.from !== owner.id) return;
        const response = parseTicTacToeBootstrapResponse(
          event.data,
          requestId,
          owner.id,
          guest.id,
        );
        if (!response) return;
        if (bootstrapTimer !== null) window.clearInterval(bootstrapTimer);
        bootstrapTimer = null;
        createSession(response.sessionId);
      });
      sendRequest();
      let attempts = 1;
      bootstrapTimer = window.setInterval(() => {
        if (!active || createdSession) {
          if (bootstrapTimer !== null) window.clearInterval(bootstrapTimer);
          bootstrapTimer = null;
          return;
        }
        if (attempts >= 10) {
          if (bootstrapTimer !== null) window.clearInterval(bootstrapTimer);
          bootstrapTimer = null;
          setIsBootstrapping(false);
          return;
        }
        attempts += 1;
        sendRequest();
      }, 1_500);
    }

    return () => {
      active = false;
      if (bootstrapTimer !== null) window.clearInterval(bootstrapTimer);
      setIsBootstrapping(false);
      unsubscribeBootstrap?.();
      unsubscribeSession?.();
      unsubscribeSynchronization?.();
      createdSession?.dispose();
    };
  }, [bridge, host.connected, host.ready, host.me?.id, host.me?.role, participantKey]);

  const dispatch = useCallback((action: TicTacToeMultiplayerAction) => {
    view?.session.dispatch(action);
  }, [view?.session]);

  return {
    snapshot: view?.snapshot ?? null,
    dispatch,
    retrySynchronization: () => view?.session.requestSnapshot() ?? false,
    isReady: view !== null && view.session.isSynchronized(),
    isSynchronizing,
    isBootstrapping,
  };
}
