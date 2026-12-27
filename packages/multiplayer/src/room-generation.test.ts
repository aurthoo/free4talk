import { describe, expect, it } from 'vitest';
import {
  createTicTacToeBootstrapRequest,
  createTicTacToeRoomSessionId,
  parseTicTacToeBootstrapResponse,
  TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND,
} from './room-generation';

describe('Tic-Tac-Toe room generation handshake', () => {
  it('creates a distinct generation for repeated rooms with the same OWNER', () => {
    const first = createTicTacToeRoomSessionId('owner-1');
    const second = createTicTacToeRoomSessionId('owner-1');
    expect(first).not.toBe(second);
    expect(first).toMatch(/^tic-tac-toe:owner-1:/);
    expect(second).toMatch(/^tic-tac-toe:owner-1:/);
  });

  it('creates a request bound to both participants and a lifecycle nonce', () => {
    const request = createTicTacToeBootstrapRequest('nonce-1', 'owner-1', 'guest-1');
    expect(request).toEqual({
      kind: TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND,
      type: 'REQUEST',
      requestId: 'nonce-1',
      ownerId: 'owner-1',
      guestId: 'guest-1',
    });
  });

  it('accepts only a matching authenticated bootstrap response', () => {
    const response = {
      kind: TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND,
      type: 'RESPONSE',
      requestId: 'nonce-1',
      ownerId: 'owner-1',
      guestId: 'guest-1',
      sessionId: createTicTacToeRoomSessionId('owner-1'),
    };
    expect(parseTicTacToeBootstrapResponse(response, 'nonce-1', 'owner-1', 'guest-1'))
      .toMatchObject({ sessionId: response.sessionId });
    expect(parseTicTacToeBootstrapResponse(response, 'stale-nonce', 'owner-1', 'guest-1')).toBeNull();
    expect(parseTicTacToeBootstrapResponse(response, 'nonce-1', 'other-owner', 'guest-1')).toBeNull();
    expect(parseTicTacToeBootstrapResponse(response, 'nonce-1', 'owner-1', 'other-guest')).toBeNull();
    expect(parseTicTacToeBootstrapResponse({ ...response, sessionId: 'tic-tac-toe:other-owner:abc' }, 'nonce-1', 'owner-1', 'guest-1')).toBeNull();
  });
});
