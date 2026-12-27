export const TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND = 'FREE4TALK_TTT_ROOM_BOOTSTRAP_V1';
const TIC_TAC_TOE_GAME_ID = 'tic-tac-toe';

export interface RoomBootstrap {
  readonly kind: string;
  readonly requestId: string;
  readonly ownerId: string;
  readonly guestId: string;
  readonly sessionId: string;
}

export interface TicTacToeRoomBootstrap extends RoomBootstrap {
  readonly kind: typeof TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND;
}

function randomToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function assertGameId(gameId: string): void {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(gameId)) {
    throw new Error('A room session requires a valid game ID.');
  }
}

function bootstrapKind(gameId: string, kind?: string): string {
  assertGameId(gameId);
  if (kind !== undefined) {
    if (!kind.trim()) throw new Error('A room bootstrap requires a message kind.');
    return kind;
  }
  return `FREE4TALK_${gameId.replaceAll('-', '_').toUpperCase()}_ROOM_BOOTSTRAP_V1`;
}

/** Creates an OWNER-generated identity unique to this live room session. */
export function createRoomSessionId(gameId: string, ownerId: string): string {
  assertGameId(gameId);
  if (!ownerId.trim()) throw new Error('A room session requires an OWNER identity.');
  return `${gameId}:${encodeURIComponent(ownerId)}:${randomToken()}`;
}

export function createRoomBootstrapRequest(
  gameId: string,
  requestId: string,
  ownerId: string,
  guestId: string,
  kind?: string,
): Omit<RoomBootstrap, 'sessionId'> & { readonly type: 'REQUEST' } {
  return {
    kind: bootstrapKind(gameId, kind),
    type: 'REQUEST',
    requestId,
    ownerId,
    guestId,
  };
}

export function parseRoomBootstrapResponse(
  value: unknown,
  gameId: string,
  expectedRequestId: string,
  expectedOwnerId: string,
  expectedGuestId: string,
  kind?: string,
): RoomBootstrap | null {
  const expectedKind = bootstrapKind(gameId, kind);
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  if (
    candidate.kind !== expectedKind ||
    candidate.type !== 'RESPONSE' ||
    candidate.requestId !== expectedRequestId ||
    candidate.ownerId !== expectedOwnerId ||
    candidate.guestId !== expectedGuestId ||
    typeof candidate.sessionId !== 'string' ||
    !candidate.sessionId.startsWith(`${gameId}:${encodeURIComponent(expectedOwnerId)}:`)
  ) return null;
  return {
    kind: expectedKind,
    requestId: expectedRequestId,
    ownerId: expectedOwnerId,
    guestId: expectedGuestId,
    sessionId: candidate.sessionId,
  };
}

/** Compatibility wrapper preserving Tic-Tac-Toe's existing room identity. */
export function createTicTacToeRoomSessionId(ownerId: string): string {
  return createRoomSessionId(TIC_TAC_TOE_GAME_ID, ownerId);
}

export function createTicTacToeBootstrapRequest(
  requestId: string,
  ownerId: string,
  guestId: string,
): Omit<TicTacToeRoomBootstrap, 'sessionId'> & { readonly type: 'REQUEST' } {
  const request = createRoomBootstrapRequest(
    TIC_TAC_TOE_GAME_ID,
    requestId,
    ownerId,
    guestId,
    TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND,
  );
  return { ...request, kind: TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND };
}

export function parseTicTacToeBootstrapResponse(
  value: unknown,
  expectedRequestId: string,
  expectedOwnerId: string,
  expectedGuestId: string,
): TicTacToeRoomBootstrap | null {
  const response = parseRoomBootstrapResponse(
    value,
    TIC_TAC_TOE_GAME_ID,
    expectedRequestId,
    expectedOwnerId,
    expectedGuestId,
    TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND,
  );
  return response ? { ...response, kind: TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND } : null;
}
