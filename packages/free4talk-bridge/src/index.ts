export const FREE4TALK_PARENT_ORIGIN = 'https://www.free4talk.com';

export type Free4TalkCommand = 'ME' | 'PARTICIPANT_LIST' | 'DISPLAY_MODE' | 'MESSAGE';

export interface Free4TalkHostEvent {
  readonly cmd: Free4TalkCommand;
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

const HOST_COMMANDS = new Set<Free4TalkCommand>(['ME', 'PARTICIPANT_LIST', 'DISPLAY_MODE', 'MESSAGE']);

export function createFree4TalkBridge(options: Free4TalkBridgeOptions) {
  const parentOrigin = options.parentOrigin ?? FREE4TALK_PARENT_ORIGIN;
  let connected = false;

  const handleMessage = (event: MessageEvent<unknown>) => {
    if (event.source !== window.parent || event.origin !== parentOrigin) return;
    if (!isRecord(event.data) || typeof event.data.cmd !== 'string') return;

    const command = event.data.cmd;
    if (!HOST_COMMANDS.has(command as Free4TalkCommand)) {
      options.onProtocolWarning?.(`Ignored unsupported host command: ${command}`);
      return;
    }

    options.onEvent({ cmd: command as Free4TalkCommand, raw: event.data });
  };

  return {
    connect() {
      if (connected || window.parent === window) return;
      window.addEventListener('message', handleMessage);
      connected = true;
      // The official protocol requires READY after the listener is registered.
      window.parent.postMessage({ cmd: 'READY' }, parentOrigin);
    },
    disconnect() {
      if (!connected) return;
      window.removeEventListener('message', handleMessage);
      connected = false;
    },
    get isConnected() {
      return connected;
    },
  };
}
