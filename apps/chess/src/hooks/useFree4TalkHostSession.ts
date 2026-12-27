import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { createFree4TalkBridge, createFree4TalkHostSession } from '@free4talk/free4talk-bridge';

export function useFree4TalkHostSession() {
  const [runtime] = useState(() => {
    const bridge = createFree4TalkBridge({ onEvent: () => undefined });
    return { bridge, session: createFree4TalkHostSession(bridge) };
  });

  useEffect(() => {
    runtime.session.connect();
    return () => runtime.session.disconnect();
  }, [runtime]);

  const subscribe = useCallback(
    (onStoreChange: () => void) => runtime.session.subscribe(() => onStoreChange()),
    [runtime],
  );

  const snapshot = useSyncExternalStore(
    subscribe,
    runtime.session.getSnapshot,
    runtime.session.getSnapshot,
  );

  return { bridge: runtime.bridge, snapshot };
}
