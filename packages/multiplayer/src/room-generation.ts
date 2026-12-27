export const TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND = 'FREE4TALK_TTT_ROOM_BOOTSTRAP_V1';

export interface TicTacToeRoomBootstrap {
  readonly kind: typeof TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND;
  readonly requestId: string;
  readonly ownerId: string;
  readonly guestId: string;
  readonly sessionId: string;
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

/** Creates an OWNER-generated identity unique to this live room session. */
export function createTicTacToeRoomSessionId(ownerId: string): string {
  if (!ownerId.trim()) throw new Error('A room session requires an OWNER identity.');
  return `tic-tac-toe:${encodeURIComponent(ownerId)}:${randomToken()}`;
}

export function createTicTacToeBootstrapRequest(
  requestId: string,
  ownerId: string,
  guestId: string,
): Omit<TicTacToeRoomBootstrap, 'sessionId'> & { readonly type: 'REQUEST' } {
  return {
    kind: TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND,
    type: 'REQUEST',
    requestId,
    ownerId,
    guestId,
  };
}

export function parseTicTacToeBootstrapResponse(
  value: unknown,
  expectedRequestId: string,
  expectedOwnerId: string,
  expectedGuestId: string,
): TicTacToeRoomBootstrap | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  if (
    candidate.kind !== TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND ||
    candidate.type !== 'RESPONSE' ||
    candidate.requestId !== expectedRequestId ||
    candidate.ownerId !== expectedOwnerId ||
    candidate.guestId !== expectedGuestId ||
    typeof candidate.sessionId !== 'string' ||
    !candidate.sessionId.startsWith(`tic-tac-toe:${encodeURIComponent(expectedOwnerId)}:`)
  ) return null;
  return {
    kind: TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND,
    requestId: expectedRequestId,
    ownerId: expectedOwnerId,
    guestId: expectedGuestId,
    sessionId: candidate.sessionId,
  };
}
