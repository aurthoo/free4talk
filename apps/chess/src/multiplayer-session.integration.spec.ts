// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  Free4TalkHostEvent,
  Free4TalkHostSessionSnapshot,
} from '@free4talk/free4talk-bridge';
import { useFree4TalkChessSession } from './hooks/useFree4TalkChessSession';

interface Bridge {
  readonly id: string;
  readonly sent: Array<{ readonly to: string | readonly string[]; readonly data: unknown }>;
  sendTcpMessage(to: string | readonly string[], data: unknown): boolean;
  sendUdpMessage(to: string | readonly string[], data: unknown): boolean;
  subscribe(handler: (event: Free4TalkHostEvent) => void): () => void;
  emit(event: Free4TalkHostEvent): void;
}

interface Network {
  readonly bridges: Map<string, Bridge>;
  createBridge(id: string): Bridge;
}

function createNetwork(): Network {
  const bridges = new Map<string, Bridge>();
  return {
    bridges,
    createBridge(id) {
      const subscribers = new Set<(event: Free4TalkHostEvent) => void>();
      const sent: Array<{ readonly to: string | readonly string[]; readonly data: unknown }> = [];
      const send = (to: string | readonly string[], data: unknown) => {
        sent.push({ to, data });
        const recipients = typeof to === 'string' ? [to] : to;
        for (const recipient of recipients) {
          bridges.get(recipient)?.emit({
            cmd: 'MESSAGE',
            from: id,
            data,
            raw: { cmd: 'MESSAGE', from: id, data },
          });
        }
        return true;
      };
      const bridge: Bridge = {
        id,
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
      bridges.set(id, bridge);
      return bridge;
    },
  };
}

function hostSnapshot(role: 'OWNER' | 'GUEST'): Free4TalkHostSessionSnapshot {
  return {
    connected: true,
    ready: true,
    me: { id: role === 'OWNER' ? 'owner-1' : 'guest-1', role },
    participants: [
      { id: 'owner-1', role: 'OWNER' },
      { id: 'guest-1', role: 'GUEST' },
    ],
    displayMode: 'NORMAL',
    isOwner: role === 'OWNER',
  };
}

type SessionHookValue = ReturnType<typeof useFree4TalkChessSession>;
interface Client {
  readonly role: 'OWNER' | 'GUEST';
  readonly bridge: Bridge;
  readonly root: Root;
  readonly container: ReturnType<typeof globalThis.document.createElement>;
  result: SessionHookValue | null;
}

const clients: Client[] = [];
const network = createNetwork();

function SessionProbe({ client }: { readonly client: Client }) {
  client.result = useFree4TalkChessSession(client.bridge, hostSnapshot(client.role));
  return null;
}

function createClient(role: 'OWNER' | 'GUEST'): Client {
  const id = role === 'OWNER' ? 'owner-1' : 'guest-1';
  const container = globalThis.document.createElement('div');
  globalThis.document.body.appendChild(container);
  const client: Client = {
    role,
    bridge: network.createBridge(id),
    root: createRoot(container),
    container,
    result: null,
  };
  clients.push(client);
  return client;
}

async function renderClient(client: Client): Promise<void> {
  await act(async () => client.root.render(createElement(SessionProbe, { client })));
}

async function mountPair(): Promise<{ owner: Client; guest: Client }> {
  const owner = createClient('OWNER');
  const guest = createClient('GUEST');
  await renderClient(owner);
  await renderClient(guest);
  return { owner, guest };
}

async function startMatch(owner: Client, guest: Client): Promise<void> {
  await act(async () => owner.result?.dispatch({ type: 'CHALLENGE', timeControlMinutes: 5 }));
  await act(async () => guest.result?.dispatch({ type: 'ACCEPT_CHALLENGE' }));
}

async function unmountClient(client: Client): Promise<void> {
  await act(async () => client.root.unmount());
  client.container.remove();
  clients.splice(clients.indexOf(client), 1);
}

function getBootstrapRequest(bridge: Bridge): Record<string, unknown> {
  const request = bridge.sent.find(({ data }) =>
    typeof data === 'object' &&
    data !== null &&
    !Array.isArray(data) &&
    'kind' in data &&
    data.kind === 'FREE4TALK_CHESS_ROOM_BOOTSTRAP_V1' &&
    'type' in data &&
    data.type === 'REQUEST',
  )?.data;
  if (typeof request !== 'object' || request === null || Array.isArray(request)) {
    throw new Error('Expected the guest to send a bootstrap request.');
  }
  return request as Record<string, unknown>;
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
});

afterEach(async () => {
  for (const client of [...clients]) await unmountClient(client);
  network.bridges.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('authoritative Chess room sessions', () => {
  it('requires guest acceptance before starting either clock', async () => {
    const { owner, guest } = await mountPair();
    expect(owner.result?.snapshot?.state.phase).toBe('lobby');
    expect(guest.result?.snapshot?.state.phase).toBe('lobby');

    await act(async () => owner.result?.dispatch({ type: 'CHALLENGE', timeControlMinutes: 5 }));
    const pendingOwnerState = owner.result?.snapshot?.state;
    const pendingGuestState = guest.result?.snapshot?.state;
    expect(pendingOwnerState?.phase).toBe('challenge-pending');
    expect(pendingGuestState?.phase).toBe('challenge-pending');
    expect(pendingOwnerState?.turnStartedAtMs).toBeNull();
    expect(pendingGuestState?.turnStartedAtMs).toBeNull();

    await act(async () => guest.result?.dispatch({ type: 'ACCEPT_CHALLENGE' }));
    expect(owner.result?.snapshot?.state.phase).toBe('playing');
    expect(guest.result?.snapshot?.state.phase).toBe('playing');
    expect(owner.result?.snapshot?.state.game.turn).toBe('w');
    expect(owner.result?.snapshot?.state.whiteMs).toBe(5 * 60_000);
    expect(owner.result?.snapshot?.state.blackMs).toBe(5 * 60_000);
  });

  it('synchronizes only OWNER-accepted legal moves to the GUEST', async () => {
    const { owner, guest } = await mountPair();
    await startMatch(owner, guest);

    await act(async () => owner.result?.dispatch({
      type: 'MOVE',
      move: { from: 'e2', to: 'e4' },
    }));
    expect(owner.result?.snapshot?.state.game.fen).toBe(guest.result?.snapshot?.state.game.fen);
    expect(guest.result?.snapshot?.state.game.moves).toEqual([{ from: 'e2', to: 'e4' }]);
    expect(guest.result?.snapshot?.state.game.turn).toBe('b');
  });

  it('recovers a reconnecting GUEST from the current OWNER snapshot', async () => {
    const { owner, guest: oldGuest } = await mountPair();
    const originalRequestId = getBootstrapRequest(oldGuest.bridge).requestId;
    await startMatch(owner, oldGuest);
    await act(async () => owner.result?.dispatch({
      type: 'MOVE',
      move: { from: 'e2', to: 'e4' },
    }));
    const currentOwnerSnapshot = owner.result?.snapshot;
    await unmountClient(oldGuest);

    const guest = createClient('GUEST');
    await renderClient(guest);
    const reconnectRequestId = getBootstrapRequest(guest.bridge).requestId;
    expect(reconnectRequestId).not.toBe(originalRequestId);
    expect(guest.result?.isReady).toBe(true);
    expect(guest.result?.snapshot?.revision).toBe(currentOwnerSnapshot?.revision);
    expect(guest.result?.snapshot?.state.game.fen).toBe(currentOwnerSnapshot?.state.game.fen);
    expect(guest.result?.snapshot?.state.phase).toBe('playing');
  });

  it('does not send snapshots to unassigned room participants', async () => {
    const { owner } = await mountPair();
    const session = owner.result?.snapshot;
    if (!session) throw new Error('Expected the OWNER to create a room session.');
    const sendsBefore = owner.bridge.sent.length;

    await act(async () => {
      owner.bridge.emit({
        cmd: 'MESSAGE',
        from: 'spectator-1',
        data: {
          protocolVersion: 1,
          sessionId: session.sessionId,
          messageId: 'spectator-1:1',
          sequence: 1,
          senderId: 'forged-id',
          type: 'SESSION_SNAPSHOT_REQUEST',
          payload: { knownRevision: session.revision },
          sentAt: 0,
        },
        raw: { cmd: 'MESSAGE' },
      });
    });

    expect(owner.bridge.sent.slice(sendsBefore)).toEqual([]);
  });

  it('rejects a GUEST move out of turn without an optimistic board update', async () => {
    const { owner, guest } = await mountPair();
    await startMatch(owner, guest);
    const beforeRevision = guest.result?.snapshot?.revision;
    const beforeFen = guest.result?.snapshot?.state.game.fen;

    await act(async () => guest.result?.dispatch({
      type: 'MOVE',
      move: { from: 'e7', to: 'e5' },
    }));

    expect(owner.result?.snapshot?.revision).toBe(beforeRevision);
    expect(guest.result?.snapshot?.revision).toBe(beforeRevision);
    expect(guest.result?.snapshot?.state.game.fen).toBe(beforeFen);
  });

  it('expires the active clock through the OWNER and synchronizes the result', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const { owner, guest } = await mountPair();
    await startMatch(owner, guest);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5 * 60_000 + 20);
    });

    expect(owner.result?.snapshot?.state.phase).toBe('finished');
    expect(owner.result?.snapshot?.state.result).toEqual({ winner: 'b', reason: 'timeout' });
    expect(guest.result?.snapshot?.state.result).toEqual({ winner: 'b', reason: 'timeout' });
  });
});
