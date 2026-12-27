import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Free4TalkHostEvent, Free4TalkHostSessionSnapshot } from '@free4talk/free4talk-bridge';
import {
  createAuthoritativeSession,
  createFree4TalkTransport,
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

export function useFree4TalkTicTacToeSession(
  bridge: Bridge,
  host: Free4TalkHostSessionSnapshot,
) {
  const [view, setView] = useState<SessionView | null>(null);
  const [isSynchronizing, setIsSynchronizing] = useState(false);
  const participantKey = useMemo(
    () => host.participants.map(({ id, role }) => `${id}:${role}`).sort().join('|'),
    [host.participants],
  );

  useEffect(() => {
    if (!host.connected || !host.ready || !host.me) {
      setView(null);
      setIsSynchronizing(false);
      return;
    }

    const owner = host.participants.find((participant) => participant.role === 'OWNER');
    const guest = host.participants.find((participant) => participant.role === 'GUEST');
    const meIsAssignedParticipant = host.participants.some(
      (participant) => participant.id === host.me?.id && participant.role === host.me?.role,
    );
    if (!owner || !guest || owner.id === guest.id || host.participants.length !== 2 || !meIsAssignedParticipant) {
      setView(null);
      setIsSynchronizing(false);
      return;
    }

    const participants = [owner.id, guest.id] as const;
    const transport = createFree4TalkTransport({
      bridge,
      localPlayerId: host.me.id,
      getRecipients: () => participants.filter((id) => id !== host.me?.id),
    });
    const initialState = createTicTacToeMultiplayerState(owner.id, guest.id);
    // Never reuse a cached snapshot across host lifecycle transitions: the host
    // protocol exposes no room ID, so an identical participant pair may be a new room.
    // Guests recover from the current OWNER through SESSION_SNAPSHOT_REQUEST.
    const initialSnapshot = {
      sessionId: `tic-tac-toe:${owner.id}`,
      revision: 0,
      ownerId: owner.id,
      state: initialState,
    };
    const session = createAuthoritativeSession({
      initialSnapshot,
      localPlayerId: host.me.id,
      transport,
      isAction: isTicTacToeMultiplayerAction,
      isState: isTicTacToeMultiplayerState,
      validateAction: validateTicTacToeMove,
      reduce: reduceTicTacToeMultiplayerState,
    });
    setView({ snapshot: session.getSnapshot(), session });
    setIsSynchronizing(session.isSynchronizing());
    const unsubscribeSynchronization = session.subscribeSynchronization(setIsSynchronizing);
    const unsubscribe = session.subscribe((snapshot) => {
      setView((current) => current?.session === session ? { snapshot, session } : current);
    });
    session.requestSnapshot();

    return () => {
      unsubscribe();
      unsubscribeSynchronization();
      session.dispose();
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
  };
}
