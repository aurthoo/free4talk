import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  const cachedSnapshot = useRef<{ key: string; snapshot: SessionSnapshot<TicTacToeMultiplayerState> } | null>(null);
  const participantKey = useMemo(
    () => host.participants.map(({ id, role }) => `${id}:${role}`).sort().join('|'),
    [host.participants],
  );

  useEffect(() => {
    if (!host.ready || !host.me) {
      setView(null);
      setIsSynchronizing(false);
      return;
    }

    const owner = host.participants.find((participant) => participant.role === 'OWNER');
    const guest = host.participants.find((participant) => participant.role === 'GUEST');
    if (!owner || !guest || owner.id === guest.id || host.participants.length !== 2) {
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
    const cached = cachedSnapshot.current;
    const initialSnapshot = cached?.key === participantKey && cached.snapshot.ownerId === owner.id
      ? cached.snapshot
      : {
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
      cachedSnapshot.current = { key: participantKey, snapshot };
      setView((current) => current?.session === session ? { snapshot, session } : current);
    });
    session.requestSnapshot();

    return () => {
      cachedSnapshot.current = { key: participantKey, snapshot: session.getSnapshot() };
      unsubscribe();
      unsubscribeSynchronization();
      session.dispose();
    };
  }, [bridge, host.ready, host.me?.id, participantKey]);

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
