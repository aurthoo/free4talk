import type { Free4TalkHostEvent } from './index';

export type Free4TalkParticipantRole = 'OWNER' | 'GUEST';
export type Free4TalkDisplayMode = 'NORMAL' | 'MINIMIZED';

export interface Free4TalkParticipant {
  readonly id: string;
  readonly role: Free4TalkParticipantRole;
}

export interface Free4TalkHostSessionSnapshot {
  readonly connected: boolean;
  readonly ready: boolean;
  readonly me: Free4TalkParticipant | null;
  readonly participants: readonly Free4TalkParticipant[];
  readonly displayMode: Free4TalkDisplayMode | null;
  readonly isOwner: boolean;
}

export interface Free4TalkHostSessionBridge {
  connect(): void;
  disconnect(): void;
  subscribe(handler: (event: Free4TalkHostEvent) => void): () => void;
  readonly isConnected: boolean;
  readonly isInitialized: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseParticipant(value: unknown): Free4TalkParticipant | null {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id.trim()) return null;
  if (value.role !== 'OWNER' && value.role !== 'GUEST') return null;
  return { id: value.id, role: value.role };
}

function sameParticipants(
  left: readonly Free4TalkParticipant[],
  right: readonly Free4TalkParticipant[],
): boolean {
  return left.length === right.length &&
    left.every((participant, index) =>
      participant.id === right[index]?.id && participant.role === right[index]?.role);
}

/**
 * Production Free4Talk hosts deliver PARTICIPANT_LIST as remote participants
 * only; the local participant is identified exclusively by the ME event.
 * Merge the authoritative local entry into the roster so every consumer sees
 * one consistent participant list. A host that includes the local participant
 * is normalized in place instead of duplicated.
 */
function withLocalParticipant(
  roster: readonly Free4TalkParticipant[],
  me: Free4TalkParticipant | null,
): Free4TalkParticipant[] {
  if (!me) return [...roster];
  const index = roster.findIndex((participant) => participant.id === me.id);
  if (index === -1) return [...roster, me];
  const participants = [...roster];
  participants[index] = me;
  return participants;
}

export type Free4TalkRoomStatus =
  | 'standalone'
  | 'connecting'
  | 'rejoining'
  | 'waiting-for-opponent'
  | 'owner-left'
  | 'ready';

/** Derives a user-facing room state from the latest host-authenticated roster. */
export function getFree4TalkRoomStatus(
  snapshot: Free4TalkHostSessionSnapshot,
): Free4TalkRoomStatus {
  if (!snapshot.connected) return 'standalone';
  if (!snapshot.ready) return 'connecting';
  if (!snapshot.me) return 'rejoining';

  const localParticipant = snapshot.participants.find(
    (participant) =>
      participant.id === snapshot.me?.id && participant.role === snapshot.me?.role,
  );
  if (!localParticipant) return 'rejoining';

  const owner = snapshot.participants.find((participant) => participant.role === 'OWNER');
  if (snapshot.me.role === 'GUEST' && !owner) return 'owner-left';
  if (snapshot.me.role === 'OWNER' && !snapshot.participants.some((p) => p.role === 'GUEST')) {
    return 'waiting-for-opponent';
  }
  return 'ready';
}


export interface Free4TalkGameAssignment {
  readonly owner: Free4TalkParticipant;
  readonly guest: Free4TalkParticipant;
  readonly local: Free4TalkParticipant;
}

/**
 * Returns a game assignment only when the current host identity and complete
 * two-player roster agree. Any replacement, role transition, or extra player
 * invalidates the assignment until a fresh consistent roster is received.
 */
export function getFree4TalkGameAssignment(
  snapshot: Free4TalkHostSessionSnapshot,
): Free4TalkGameAssignment | null {
  if (!snapshot.connected || !snapshot.ready || !snapshot.me) return null;
  if (snapshot.participants.length !== 2) return null;

  const owner = snapshot.participants.find((participant) => participant.role === 'OWNER');
  const guest = snapshot.participants.find((participant) => participant.role === 'GUEST');
  if (!owner || !guest || owner.id === guest.id) return null;

  const local = snapshot.participants.find(
    (participant) =>
      participant.id === snapshot.me?.id && participant.role === snapshot.me?.role,
  );
  if (!local) return null;

  return { owner, guest, local };
}

/** Owns the verified Free4Talk host lifecycle and exposes immutable room state. */
export function createFree4TalkHostSession(bridge: Free4TalkHostSessionBridge) {
  let snapshot: Free4TalkHostSessionSnapshot = {
    connected: false,
    ready: false,
    me: null,
    participants: [],
    displayMode: null,
    isOwner: false,
  };
  const listeners = new Set<(next: Free4TalkHostSessionSnapshot) => void>();
  let unsubscribe: (() => void) | null = null;
  let lifecycleGeneration = 0;
  let ownerDepartureLatched = false;

  const publish = (patch: Partial<Free4TalkHostSessionSnapshot>) => {
    const next = { ...snapshot, ...patch };
    if (
      next.connected === snapshot.connected &&
      next.ready === snapshot.ready &&
      next.me?.id === snapshot.me?.id &&
      next.me?.role === snapshot.me?.role &&
      sameParticipants(next.participants, snapshot.participants) &&
      next.displayMode === snapshot.displayMode &&
      next.isOwner === snapshot.isOwner
    ) return;
    snapshot = next;
    listeners.forEach((listener) => listener(snapshot));
  };

  const handleEvent = (event: Free4TalkHostEvent) => {
    switch (event.cmd) {
      case 'ME': {
        const me = parseParticipant(event.data);
        if (!me) return;
        // A changed host identity starts a new participant context. Do not let the
        // previous room's roster briefly authorize a game for the new identity.
        // The first ME (from null) is not a change: keep any early roster and
        // synthesize the local entry into it.
        const identityChanged = snapshot.me !== null &&
          (snapshot.me.id !== me.id || snapshot.me.role !== me.role);
        publish({
          me,
          ...(identityChanged
            ? { participants: [] }
            // A roster delivered before ME must still contain the local entry.
            : { participants: withLocalParticipant(snapshot.participants, me) }),
          isOwner: me.role === 'OWNER',
        });
        return;
      }
      case 'PARTICIPANT_LIST': {
        if (!Array.isArray(event.data)) return;
        const incoming = event.data
          .map(parseParticipant)
          .filter((participant): participant is Free4TalkParticipant => participant !== null);
        const hadActiveOwner = snapshot.me?.role === 'GUEST' &&
          snapshot.participants.some((participant) => participant.role === 'OWNER');
        const ownerStillPresent = incoming.some((participant) => participant.role === 'OWNER');
        if (hadActiveOwner && !ownerStillPresent) ownerDepartureLatched = true;

        // Once the authoritative roster reports the OWNER's departure, stale
        // roster deliveries cannot resurrect that room. A new connection
        // lifecycle is required before another OWNER can be accepted.
        // The published roster always carries the authoritative ME entry,
        // because production hosts report remote participants only.
        const participants = ownerDepartureLatched
          ? withLocalParticipant(
              incoming.filter((participant) =>
                participant.id === snapshot.me?.id && participant.role === 'GUEST'),
              snapshot.me,
            )
          : withLocalParticipant(incoming, snapshot.me);
        publish({ participants });
        return;
      }
      case 'DISPLAY_MODE':
        if (event.data === 'NORMAL' || event.data === 'MINIMIZED') {
          publish({ displayMode: event.data });
        }
        return;
      case 'READY':
        publish({ ready: true });
        return;
      case 'MESSAGE':
        return;
    }
  };

  return {
    connect() {
      if (unsubscribe) return;
      const generation = ++lifecycleGeneration;
      ownerDepartureLatched = false;
      unsubscribe = bridge.subscribe((event) => {
        if (generation !== lifecycleGeneration) return;
        handleEvent(event);
      });
      bridge.connect();
      publish({ connected: bridge.isConnected, ready: bridge.isInitialized });
    },
    disconnect() {
      if (!unsubscribe) return;
      lifecycleGeneration += 1;
      ownerDepartureLatched = false;
      unsubscribe();
      unsubscribe = null;
      bridge.disconnect();
      publish({
        connected: false,
        ready: false,
        me: null,
        participants: [],
        displayMode: null,
        isOwner: false,
      });
    },
    getSnapshot() {
      return snapshot;
    },
    subscribe(listener: (next: Free4TalkHostSessionSnapshot) => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
