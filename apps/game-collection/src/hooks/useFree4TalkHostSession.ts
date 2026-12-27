import { useEffect, useState, useSyncExternalStore } from 'react';
import { createFree4TalkBridge } from '@free4talk/free4talk-bridge';
import { createFree4TalkHostSession } from '@free4talk/free4talk-bridge';

export function useFree4TalkHostSession() {
  const [session] = useState(() => {
    const bridge = createFree4TalkBridge({ onEvent: () => undefined });
    return createFree4TalkHostSession(bridge);
  });

  useEffect(() => {
    session.connect();
    return () => session.disconnect();
  }, [session]);

  return useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
}
