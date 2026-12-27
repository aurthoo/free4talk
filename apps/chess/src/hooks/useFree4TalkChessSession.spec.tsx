// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  Free4TalkHostEvent,
  Free4TalkHostSessionSnapshot,
} from '@free4talk/free4talk-bridge';
import { useFree4TalkChessSession } from './useFree4TalkChessSession';

interface BridgeHarness {
  readonly sent: Array<{ readonly to: string | readonly string[]; readonly data: unknown }>;
  readonly sendTcpMessage: (to: string | readonly string[], data: unknown) => boolean;
  readonly sendUdpMessage: (to: string | readonly string[], data: unknown) => boolean;
  readonly subscribe: (handler: (event: Free4TalkHostEvent) => void) => () => void;
  emit(event: Free4TalkHostEvent): void;
}

function createBridgeHarness(): BridgeHarness {
  const subscribers = new Set<(event: Free4TalkHostEvent) => void>();
  const sent: Array<{ readonly to: string | readonly string[]; readonly data: unknown }> = [];
  const send = (to: string | readonly string[], data: unknown) => {
    sent.push({ to, data });
    return true;
  };
  return {
    sent,
    sendTcpMessage: vi.fn(send),
    sendUdpMessage: vi.fn(send),
    subscribe(handler) {
      subscribers.add(handler);
      return () => subscribers.delete(handler);
    },
    emit(event) {
      subscribers.forEach((subscriber) => subscriber(event));
    },
  };
}

function hostSnapshot(
  role: 'OWNER' | 'GUEST',
  ready = true,
  participants = [
    { id: 'owner-1', role: 'OWNER' as const },
    { id: 'guest-1', role: 'GUEST' as const },
  ],
): Free4TalkHostSessionSnapshot {
  return {
    connected: true,
    ready,
    me: { id: role === 'OWNER' ? 'owner-1' : 'guest-1', role },
    participants,
    displayMode: 'NORMAL',
    isOwner: role === 'OWNER',
  };
}

type SessionHookValue = ReturnType<typeof useFree4TalkChessSession>;
let current: SessionHookValue | null;
let root: Root;
let container: ReturnType<typeof globalThis.document.createElement>;

function Probe({
  bridge,
  host,
}: {
  readonly bridge: BridgeHarness;
  readonly host: Free4TalkHostSessionSnapshot;
}) {
  current = useFree4TalkChessSession(bridge, host);
  return createElement('output', null, current.snapshot?.state.phase ?? 'waiting');
}

async function renderProbe(bridge: BridgeHarness, host: Free4TalkHostSessionSnapshot) {
  await act(async () => {
    root.render(createElement(Probe, { bridge, host }));
  });
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  current = null;
  container = globalThis.document.createElement('div');
  globalThis.document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe('useFree4TalkChessSession', () => {
  it('waits for host readiness and the exact OWNER/GUEST roster', async () => {
    const bridge = createBridgeHarness();
    await renderProbe(bridge, hostSnapshot('OWNER', false));
    expect(current?.snapshot).toBeNull();
    expect(bridge.sent).toHaveLength(0);

    await renderProbe(bridge, hostSnapshot('OWNER'));
    expect(current?.snapshot?.state.phase).toBe('lobby');
    expect(current?.isReady).toBe(true);
  });

  it('does not create a session for extra participants', async () => {
    const bridge = createBridgeHarness();
    await renderProbe(bridge, hostSnapshot('OWNER', true, [
      { id: 'owner-1', role: 'OWNER' },
      { id: 'guest-1', role: 'GUEST' },
      { id: 'guest-2', role: 'GUEST' },
    ]));

    expect(current?.snapshot).toBeNull();
    expect(bridge.sent).toHaveLength(0);
  });

  it('bootstraps the guest only from an authenticated OWNER response with a fresh nonce', async () => {
    const bridge = createBridgeHarness();
    await renderProbe(bridge, hostSnapshot('GUEST'));
    const request = bridge.sent[0]?.data as Record<string, unknown>;
    expect(request).toMatchObject({
      kind: 'FREE4TALK_CHESS_ROOM_BOOTSTRAP_V1',
      type: 'REQUEST',
      ownerId: 'owner-1',
      guestId: 'guest-1',
    });
    expect(request.requestId).toEqual(expect.any(String));
    expect(String(request.requestId).length).toBeGreaterThan(0);

    const response = {
      kind: request.kind,
      type: 'RESPONSE',
      requestId: request.requestId,
      ownerId: request.ownerId,
      guestId: request.guestId,
      sessionId: 'chess:owner-1:room-generation',
    };
    const message = (from: string): Free4TalkHostEvent => ({
      cmd: 'MESSAGE',
      from,
      data: response,
      raw: { cmd: 'MESSAGE', from, data: response },
    });

    await act(async () => bridge.emit(message('attacker')));
    expect(current?.snapshot).toBeNull();
    await act(async () => bridge.emit(message('owner-1')));
    expect(current?.snapshot?.sessionId).toBe('chess:owner-1:room-generation');
    expect(current?.isSynchronizing).toBe(true);
  });

  it('invalidates the current session when the roster or local role changes', async () => {
    const bridge = createBridgeHarness();
    await renderProbe(bridge, hostSnapshot('OWNER'));
    expect(current?.snapshot).not.toBeNull();

    await renderProbe(bridge, hostSnapshot('OWNER', true, [
      { id: 'owner-1', role: 'OWNER' },
      { id: 'guest-1', role: 'GUEST' },
      { id: 'guest-2', role: 'GUEST' },
    ]));
    expect(current?.snapshot).toBeNull();

    await renderProbe(bridge, hostSnapshot('GUEST'));
    expect(current?.snapshot).toBeNull();
  });
});
