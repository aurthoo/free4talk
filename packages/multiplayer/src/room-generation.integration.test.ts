import { describe, expect, it } from 'vitest';
import type { Free4TalkHostEvent } from '@free4talk/free4talk-bridge';
import { createAuthoritativeSession } from './session';
import { createFree4TalkTransport } from './free4talk-transport';
import {
  createTicTacToeBootstrapRequest,
  createTicTacToeRoomSessionId,
  parseTicTacToeBootstrapResponse,
  TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND,
} from './room-generation';
import type { GameTransport } from './index';

interface State { count: number }
interface Action { amount: number }

function createTwoClientBridge() {
  const handlers = new Map<string, Set<(event: Free4TalkHostEvent) => void>>();
  const bridge = (localId: string) => ({
    sendTcpMessage(to: string | readonly string[], data: unknown) {
      const recipients = typeof to === 'string' ? [to] : to;
      for (const recipient of recipients) {
        for (const handler of handlers.get(recipient) ?? []) {
          handler({ cmd: 'MESSAGE', from: localId, data, raw: {} });
        }
      }
      return true;
    },
    sendUdpMessage(to: string | readonly string[], data: unknown) {
      return this.sendTcpMessage(to, data);
    },
    subscribe(handler: (event: Free4TalkHostEvent) => void) {
      const ownHandlers = handlers.get(localId) ?? new Set();
      ownHandlers.add(handler);
      handlers.set(localId, ownHandlers);
      return () => ownHandlers.delete(handler);
    },
  });
  return { owner: bridge('owner-1'), guest: bridge('guest-1') };
}

function getCreatedSession(ref: { current: ReturnType<typeof makeSession> | null }): ReturnType<typeof makeSession> {
  if (!ref.current) throw new Error('Expected GUEST session bootstrap to complete.');
  return ref.current;
}

function makeSession(
  transport: GameTransport,
  localPlayerId: string,
  sessionId: string,
) {
  return createAuthoritativeSession<State, Action>({
    initialSnapshot: {
      sessionId,
      revision: 0,
      ownerId: 'owner-1',
      state: { count: 0 },
    },
    localPlayerId,
    transport,
    isAction: (value): value is Action =>
      typeof value === 'object' && value !== null &&
      'amount' in value && typeof value.amount === 'number',
    isState: (value): value is State =>
      typeof value === 'object' && value !== null &&
      'count' in value && typeof value.count === 'number',
    validateAction: (_state, action) => action.amount > 0,
    reduce: (state, action) => ({ count: state.count + action.amount }),
  });
}

describe('two-client room generation and multiplayer integration', () => {
  it('bootstraps GUEST into OWNER generation, recovers snapshot, and exchanges actions', () => {
    const bridges = createTwoClientBridge();
    const ownerTransport = createFree4TalkTransport({
      bridge: bridges.owner, localPlayerId: 'owner-1', getRecipients: () => ['guest-1'],
    });
    const guestTransport = createFree4TalkTransport({
      bridge: bridges.guest, localPlayerId: 'guest-1', getRecipients: () => ['owner-1'],
    });
    const sessionId = createTicTacToeRoomSessionId('owner-1');
    const ownerSession = makeSession(ownerTransport, 'owner-1', sessionId);
    const request = createTicTacToeBootstrapRequest('guest-lifecycle-1', 'owner-1', 'guest-1');
    const guestSession: { current: ReturnType<typeof makeSession> | null } = { current: null };

    const stopOwnerBootstrap = bridges.owner.subscribe((event) => {
      if (event.cmd !== 'MESSAGE' || event.from !== 'guest-1' ||
        typeof event.data !== 'object' || event.data === null) return;
      const message = event.data as Record<string, unknown>;
      if (message.kind !== TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND ||
        message.type !== 'REQUEST' || message.ownerId !== 'owner-1' ||
        message.guestId !== 'guest-1' || message.requestId !== request.requestId) return;
      bridges.owner.sendTcpMessage('guest-1', {
        kind: TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND,
        type: 'RESPONSE',
        requestId: request.requestId,
        ownerId: 'owner-1',
        guestId: 'guest-1',
        sessionId,
      });
    });

    const stopGuestBootstrap = bridges.guest.subscribe((event) => {
      if (event.cmd !== 'MESSAGE' || event.from !== 'owner-1') return;
      const response = parseTicTacToeBootstrapResponse(
        event.data, request.requestId, 'owner-1', 'guest-1',
      );
      if (!response || guestSession.current) return;
      guestSession.current = makeSession(guestTransport, 'guest-1', response.sessionId);
      guestSession.current.requestSnapshot();
    });

    bridges.guest.sendTcpMessage('owner-1', request);

    const guest = getCreatedSession(guestSession);
    expect(guest.getSnapshot()).toEqual(ownerSession.getSnapshot());
    expect(guest.isSynchronized()).toBe(true);

    guest.dispatch({ amount: 3 });
    expect(ownerSession.getSnapshot().state.count).toBe(3);
    expect(guest.getSnapshot().state.count).toBe(3);
    expect(guest.getSnapshot().revision).toBe(1);

    stopOwnerBootstrap();
    stopGuestBootstrap();
    ownerSession.dispose();
    guest.dispose();
  });

  it('does not let a previous lifecycle bootstrap response create a guest session', () => {
    const oldSessionId = createTicTacToeRoomSessionId('owner-1');
    const currentRequest = createTicTacToeBootstrapRequest(
      'current-lifecycle', 'owner-1', 'guest-1',
    );
    const staleResponse = {
      kind: TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND,
      type: 'RESPONSE',
      requestId: 'previous-lifecycle',
      ownerId: 'owner-1',
      guestId: 'guest-1',
      sessionId: oldSessionId,
    };
    expect(parseTicTacToeBootstrapResponse(
      staleResponse, currentRequest.requestId, 'owner-1', 'guest-1',
    )).toBeNull();
  });
});
