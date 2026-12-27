import { describe, expect, it } from 'vitest';
import {
  createRoomBootstrapRequest,
  createRoomSessionId,
  createTicTacToeBootstrapRequest,
  createTicTacToeRoomSessionId,
  parseRoomBootstrapResponse,
  parseTicTacToeBootstrapResponse,
  TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND,
} from './room-generation';

describe('generic room generation handshake', () => {
  it('creates game-scoped room IDs', () => {
    const sessionId = createRoomSessionId('chess', 'owner/one');
    expect(sessionId).toMatch(/^chess:owner%2Fone:/);
    expect(createRoomSessionId('chess', 'owner/one')).not.toBe(sessionId);
    expect(createRoomSessionId('tic-tac-toe', 'owner/one')).toMatch(/^tic-tac-toe:owner%2Fone:/);
  });

  it('binds bootstrap responses to the game, nonce, and both participants', () => {
    const request = createRoomBootstrapRequest('chess', 'nonce-1', 'owner-1', 'guest-1');
    expect(request).toEqual({
      kind: 'FREE4TALK_CHESS_ROOM_BOOTSTRAP_V1',
      type: 'REQUEST',
      requestId: 'nonce-1',
      ownerId: 'owner-1',
      guestId: 'guest-1',
    });
    const response = {
      ...request,
      type: 'RESPONSE',
      sessionId: createRoomSessionId('chess', 'owner-1'),
    };
    expect(parseRoomBootstrapResponse(response, 'chess', 'nonce-1', 'owner-1', 'guest-1'))
      .toMatchObject({ sessionId: response.sessionId });
    expect(parseRoomBootstrapResponse(response, 'chess', 'stale-nonce', 'owner-1', 'guest-1')).toBeNull();
    expect(parseRoomBootstrapResponse(response, 'chess', 'nonce-1', 'other-owner', 'guest-1')).toBeNull();
    expect(parseRoomBootstrapResponse(response, 'chess', 'nonce-1', 'owner-1', 'other-guest')).toBeNull();
    expect(parseRoomBootstrapResponse(response, 'tic-tac-toe', 'nonce-1', 'owner-1', 'guest-1')).toBeNull();
    expect(parseRoomBootstrapResponse(
      { ...response, sessionId: 'chess:other-owner:session' },
      'chess',
      'nonce-1',
      'owner-1',
      'guest-1',
    )).toBeNull();
  });

  it('keeps Tic-Tac-Toe wrappers compatible with the existing wire protocol', () => {
    expect(createTicTacToeBootstrapRequest('nonce-1', 'owner-1', 'guest-1').kind)
      .toBe('FREE4TALK_TTT_ROOM_BOOTSTRAP_V1');
    expect(createTicTacToeRoomSessionId('owner/one')).toMatch(/^tic-tac-toe:owner%2Fone:/);
    expect(TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND).toBe('FREE4TALK_TTT_ROOM_BOOTSTRAP_V1');
  });
});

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
