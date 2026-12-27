export const FREE4TALK_PARENT_ORIGIN = 'https://www.free4talk.com';

export type Free4TalkCommand =
  | 'ME'
  | 'PARTICIPANT_LIST'
  | 'DISPLAY_MODE'
  | 'READY'
  | 'MESSAGE';

export type Free4TalkProtocol = 'TCP' | 'UDP';
export type Free4TalkRecipient = string | readonly string[];

export interface Free4TalkHostEvent {
  readonly cmd: Free4TalkCommand;
  readonly from?: string;
  readonly data?: unknown;
  readonly raw: Readonly<Record<string, unknown>>;
}

export interface Free4TalkBridgeOptions {
  readonly parentOrigin?: string;
  readonly onEvent: (event: Free4TalkHostEvent) => void;
  readonly onProtocolWarning?: (message: string) => void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const HOST_COMMANDS = new Set<Free4TalkCommand>([
  'ME',
  'PARTICIPANT_LIST',
  'DISPLAY_MODE',
  'READY',
  'MESSAGE',
]);

function normalizeRecipients(to: Free4TalkRecipient): string | null {
  const recipients = typeof to === 'string' ? [to] : [...to];
  if (recipients.length === 0 || recipients.some((id) => !id.trim())) {
    return null;
  }

  return recipients.join('|');
}

/**
 * Thin, origin-checked adapter for the official Free4Talk iframe protocol.
 * App-specific payloads remain opaque here and must be validated by consumers.
 */
export function createFree4TalkBridge(options: Free4TalkBridgeOptions) {
  const parentOrigin = options.parentOrigin ?? FREE4TALK_PARENT_ORIGIN;
  let connected = false;
  let initialized = false;
  const subscribers = new Set<(event: Free4TalkHostEvent) => void>();

  const handleMessage = (event: MessageEvent<unknown>) => {
    if (event.source !== window.parent || event.origin !== parentOrigin) return;
    if (!isRecord(event.data) || typeof event.data.cmd !== 'string') return;

    const command = event.data.cmd;
    if (!HOST_COMMANDS.has(command as Free4TalkCommand)) {
      options.onProtocolWarning?.(`Ignored unsupported host command: ${command}`);
      return;
    }

    if (command === 'READY') initialized = true;

    const from = typeof event.data.from === 'string' ? event.data.from : undefined;
    const hostEvent: Free4TalkHostEvent = {
      cmd: command as Free4TalkCommand,
      raw: event.data,
      ...(from === undefined ? {} : { from }),
      ...(Object.hasOwn(event.data, 'data') ? { data: event.data.data } : {}),
    };
    options.onEvent(hostEvent);
    subscribers.forEach((subscriber) => subscriber(hostEvent));
  };

  const sendMessage = (
    to: Free4TalkRecipient,
    data: unknown,
    protocol: Free4TalkProtocol = 'TCP',
  ): boolean => {
    const recipientList = normalizeRecipients(to);
    if (!connected || !initialized || recipientList === null) return false;

    window.parent.postMessage(
      { cmd: 'MESSAGE', protocol, to: recipientList, data },
      parentOrigin,
    );
    return true;
  };

  return {
    connect() {
      if (connected || window.parent === window) return;
      window.addEventListener('message', handleMessage);
      connected = true;
      initialized = false;
      // The official protocol requires READY after the listener is registered.
      window.parent.postMessage({ cmd: 'READY' }, parentOrigin);
    },
    disconnect() {
      if (!connected) return;
      window.removeEventListener('message', handleMessage);
      connected = false;
      initialized = false;
    },
    subscribe(handler: (event: Free4TalkHostEvent) => void) {
      subscribers.add(handler);
      return () => subscribers.delete(handler);
    },
    sendMessage,
    sendTcpMessage(to: Free4TalkRecipient, data: unknown) {
      return sendMessage(to, data, 'TCP');
    },
    sendUdpMessage(to: Free4TalkRecipient, data: unknown) {
      return sendMessage(to, data, 'UDP');
    },
    get isConnected() {
      return connected;
    },
    get isInitialized() {
      return initialized;
    },
  };
}

export * from './host-session';
