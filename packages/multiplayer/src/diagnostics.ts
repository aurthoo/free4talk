/** Stable, privacy-safe multiplayer diagnostic identifiers. */
export type MultiplayerDiagnosticCode =
  | 'transport.message_rejected'
  | 'transport.send_failed'
  | 'session.message_rejected'
  | 'session.action_rejected'
  | 'session.snapshot_rejected'
  | 'session.snapshot_requested'
  | 'session.snapshot_retry'
  | 'session.snapshot_timeout'
  | 'session.snapshot_received'
  | 'session.disposed'
  | 'room.assignment_invalid'
  | 'room.bootstrap_retry'
  | 'room.bootstrap_timeout'
  | 'room.owner_left';

export type MultiplayerDiagnosticLevel = 'info' | 'warning' | 'error';

export interface MultiplayerDiagnostic {
  readonly id: number;
  readonly code: MultiplayerDiagnosticCode;
  readonly level: MultiplayerDiagnosticLevel;
  readonly at: number;
  /** Only bounded, non-identifying scalar metadata is accepted. */
  readonly details?: Readonly<Record<string, string | number | boolean>>;
}

export interface MultiplayerDiagnosticInput {
  readonly code: MultiplayerDiagnosticCode;
  readonly level: MultiplayerDiagnosticLevel;
  readonly at?: number;
  readonly details?: Readonly<Record<string, unknown>>;
}
export type MultiplayerDiagnosticSink = (event: MultiplayerDiagnosticInput) => void;

export interface MultiplayerDiagnosticReporter {
  readonly report: MultiplayerDiagnosticSink;
  readonly getEvents: () => readonly MultiplayerDiagnostic[];
  readonly subscribe: (listener: (events: readonly MultiplayerDiagnostic[]) => void) => () => void;
  readonly clear: () => void;
  readonly dispose: () => void;
}

const MAX_EVENTS = 50;
const SAFE_DETAIL_KEY = /^[a-z][a-zA-Z0-9_]{0,31}$/;\nconst SENSITIVE_DETAIL_KEY = /(?:^|_)(?:id|ids|identifier|payload|token|secret|message|room|player|participant|session|owner|guest)(?:$|_)/i;

function sanitizeDetails(
  details?: Readonly<Record<string, unknown>>,
): Readonly<Record<string, string | number | boolean>> | undefined {
  if (!details) return undefined;
  const safe: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(details)) {
    if (!SAFE_DETAIL_KEY.test(key) || SENSITIVE_DETAIL_KEY.test(key)) continue;
    if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) {
      safe[key] = value;
    } else if (typeof value === 'string') {
      safe[key] = value.slice(0, 80);
    }
  }
  return Object.keys(safe).length ? safe : undefined;
}

/** Creates a bounded in-memory event stream; no participant IDs or payloads are recorded. */
export function createMultiplayerDiagnosticReporter(
  options: { readonly now?: () => number; readonly maxEvents?: number } = {},
): MultiplayerDiagnosticReporter {
  const events: MultiplayerDiagnostic[] = [];
  const listeners = new Set<(next: readonly MultiplayerDiagnostic[]) => void>();
  const now = options.now ?? Date.now;
  const maxEvents = Math.max(1, Math.min(MAX_EVENTS, Math.floor(options.maxEvents ?? MAX_EVENTS)));
  let sequence = 0;
  let disposed = false;
  const publish = () => {
    const snapshot = [...events];
    listeners.forEach((listener) => listener(snapshot));
  };

  return {
    report(event: MultiplayerDiagnosticInput) {
      if (disposed) return;
      const details = sanitizeDetails(event.details);
      const next: MultiplayerDiagnostic = {
        id: ++sequence,
        code: event.code,
        level: event.level,
        at: typeof event.at === 'number' && Number.isFinite(event.at) ? event.at : now(),
        ...(details ? { details } : {}),
      };
      events.push(next);
      if (events.length > maxEvents) events.splice(0, events.length - maxEvents);
      publish();
    },
    getEvents() {
      return [...events];
    },
    subscribe(listener) {
      if (disposed) return () => undefined;
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    clear() {
      if (disposed) return;
      events.length = 0;
      publish();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      listeners.clear();
      events.length = 0;
    },
  };
}
