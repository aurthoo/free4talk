import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFree4TalkBridge, FREE4TALK_PARENT_ORIGIN } from './index';

type MessageHandler = (event: MessageEvent<unknown>) => void;

function createWindowHarness() {
  const handlers = new Set<MessageHandler>();
  const postMessage = vi.fn();
  const parent = { postMessage } as unknown as WindowProxy;
  const fakeWindow = {
    parent,
    addEventListener: vi.fn((type: string, handler: EventListenerOrEventListenerObject) => {
      if (type === 'message' && typeof handler === 'function') {
        handlers.add(handler as MessageHandler);
      }
    }),
    removeEventListener: vi.fn((type: string, handler: EventListenerOrEventListenerObject) => {
      if (type === 'message' && typeof handler === 'function') {
        handlers.delete(handler as MessageHandler);
      }
    }),
  } as unknown as Window;

  return {
    fakeWindow,
    handlers,
    postMessage,
    emit(data: unknown, origin = FREE4TALK_PARENT_ORIGIN, source: MessageEventSource | null = parent) {
      const event = { data, origin, source } as MessageEvent<unknown>;
      handlers.forEach((handler) => handler(event));
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();

});

describe('Free4Talk bridge', () => {
  it('registers the listener before notifying the host that it is ready', () => {
    const harness = createWindowHarness();
    vi.stubGlobal('window', harness.fakeWindow);
    const bridge = createFree4TalkBridge({ onEvent: vi.fn() });

    bridge.connect();

    expect(harness.fakeWindow.addEventListener).toHaveBeenCalledWith('message', expect.any(Function));
    expect(harness.postMessage).toHaveBeenCalledWith(
      { cmd: 'READY' },
      FREE4TALK_PARENT_ORIGIN,
    );
    expect(bridge.isConnected).toBe(true);
    expect(bridge.isInitialized).toBe(false);
  });

  it('accepts host messages only from the parent and configured origin', () => {
    const harness = createWindowHarness();
    vi.stubGlobal('window', harness.fakeWindow);
    const onEvent = vi.fn();
    const bridge = createFree4TalkBridge({ onEvent });
    bridge.connect();

    harness.emit({ cmd: 'ME', data: { id: 'p1', role: 'OWNER' } }, 'https://evil.example');
    harness.emit({ cmd: 'ME', data: { id: 'p1', role: 'OWNER' } }, FREE4TALK_PARENT_ORIGIN, {} as MessageEventSource);

    expect(onEvent).not.toHaveBeenCalled();
  });

  it('marks initialization only after host READY and preserves sender and payload', () => {
    const harness = createWindowHarness();
    vi.stubGlobal('window', harness.fakeWindow);
    const onEvent = vi.fn();
    const bridge = createFree4TalkBridge({ onEvent });
    bridge.connect();

    harness.emit({ cmd: 'READY' });
    harness.emit({ cmd: 'MESSAGE', from: 'p2', data: { type: 'MOVE' } });

    expect(bridge.isInitialized).toBe(true);
    expect(onEvent).toHaveBeenLastCalledWith({
      cmd: 'MESSAGE',
      from: 'p2',
      data: { type: 'MOVE' },
      raw: { cmd: 'MESSAGE', from: 'p2', data: { type: 'MOVE' } },
    });
  });

  it('sends TCP and UDP messages using the official host envelope', () => {
    const harness = createWindowHarness();
    vi.stubGlobal('window', harness.fakeWindow);
    const bridge = createFree4TalkBridge({ onEvent: vi.fn() });
    bridge.connect();
    harness.emit({ cmd: 'READY' });

    expect(bridge.sendTcpMessage(['p2', 'p3'], { type: 'START' })).toBe(true);
    expect(bridge.sendUdpMessage('p2', { type: 'POINTER', x: 1 })).toBe(true);
    expect(harness.postMessage).toHaveBeenNthCalledWith(
      2,
      { cmd: 'MESSAGE', protocol: 'TCP', to: 'p2|p3', data: { type: 'START' } },
      FREE4TALK_PARENT_ORIGIN,
    );
    expect(harness.postMessage).toHaveBeenNthCalledWith(
      3,
      { cmd: 'MESSAGE', protocol: 'UDP', to: 'p2', data: { type: 'POINTER', x: 1 } },
      FREE4TALK_PARENT_ORIGIN,
    );
  });

  it('does not send before host initialization or with invalid recipients', () => {
    const harness = createWindowHarness();
    vi.stubGlobal('window', harness.fakeWindow);
    const bridge = createFree4TalkBridge({ onEvent: vi.fn() });
    bridge.connect();

    expect(bridge.sendTcpMessage('p2', { type: 'MOVE' })).toBe(false);
    harness.emit({ cmd: 'READY' });
    expect(bridge.sendTcpMessage('', { type: 'MOVE' })).toBe(false);
    expect(harness.postMessage).toHaveBeenCalledTimes(1);
  });

  it('removes its listener and resets lifecycle state on disconnect', () => {
    const harness = createWindowHarness();
    vi.stubGlobal('window', harness.fakeWindow);
    const onEvent = vi.fn();
    const bridge = createFree4TalkBridge({ onEvent });
    bridge.connect();
    harness.emit({ cmd: 'READY' });

    onEvent.mockClear();
    bridge.disconnect();
    harness.emit({ cmd: 'MESSAGE', from: 'p2', data: 'ignored' });

    expect(bridge.isConnected).toBe(false);
    expect(bridge.isInitialized).toBe(false);
    expect(onEvent).not.toHaveBeenCalled();
  });

  it('notifies subscribed transport listeners and supports unsubscribe', () => {
    const harness = createWindowHarness();
    vi.stubGlobal('window', harness.fakeWindow);
    const bridge = createFree4TalkBridge({ onEvent: vi.fn() });
    const subscriber = vi.fn();
    const unsubscribe = bridge.subscribe(subscriber);
    bridge.connect();

    harness.emit({ cmd: 'MESSAGE', from: 'p2', data: { type: 'MOVE' } });
    unsubscribe();
    harness.emit({ cmd: 'MESSAGE', from: 'p2', data: { type: 'MOVE' } });

    expect(subscriber).toHaveBeenCalledTimes(1);
    expect(subscriber).toHaveBeenCalledWith({
      cmd: 'MESSAGE',
      from: 'p2',
      data: { type: 'MOVE' },
      raw: { cmd: 'MESSAGE', from: 'p2', data: { type: 'MOVE' } },
    });
  });
});
