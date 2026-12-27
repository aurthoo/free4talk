import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { createFree4TalkBridge, createFree4TalkHostSession } from '@free4talk/free4talk-bridge';

export function useFree4TalkHostSession() {
  const [session] = useState(() => {
    const bridge = createFree4TalkBridge({ onEvent: () => undefined });
    return createFree4TalkHostSession(bridge);
  });

  useEffect(() => {
    session.connect();
    return () => session.disconnect();
  }, [session]);

  const subscribe = useCallback(
    (onStoreChange: () => void) => session.subscribe(() => onStoreChange()),
    [session],
  );

  return useSyncExternalStore(subscribe, session.getSnapshot, session.getSnapshot);
}
