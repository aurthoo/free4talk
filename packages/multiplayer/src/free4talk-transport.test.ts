import { describe, expect, it, vi } from 'vitest';
import { createFree4TalkTransport, parseIncomingEnvelope, type Free4TalkTransportBridge } from './free4talk-transport';
import type { Free4TalkHostEvent } from '@free4talk/free4talk-bridge';
import type { GameEnvelope } from './index';

function createBridgeHarness() {
  const handlers = new Set<(event: Free4TalkHostEvent) => void>();
  const sendTcpMessage = vi.fn(() => true);
  const sendUdpMessage = vi.fn(() => true);
  const bridge: Free4TalkTransportBridge = {
    sendTcpMessage,
    sendUdpMessage,
    subscribe(handler) {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
  };
  return {
    bridge, sendTcpMessage, sendUdpMessage,
    emit(event: Free4TalkHostEvent) { handlers.forEach((handler) => handler(event)); },
  };
}

const envelope: GameEnvelope<{ move: string }> = {
  protocolVersion: 1, sessionId: 'room-1', messageId: 'm-1', sequence: 1,
  senderId: 'local', type: 'MOVE', payload: { move: 'e2-e4' }, sentAt: 100,
};

describe('Free4Talk transport', () => {
  it('uses TCP and UDP and excludes the local participant from broadcast recipients', () => {
    const h = createBridgeHarness();
    const transport = createFree4TalkTransport({
      bridge: h.bridge, localPlayerId: 'local', getRecipients: () => ['local', 'peer-a', 'peer-b'],
    });
    expect(transport.sendReliable(envelope)).toBe(true);
    expect(transport.sendEphemeral(envelope)).toBe(true);
    expect(h.sendTcpMessage).toHaveBeenCalledWith(['peer-a', 'peer-b'], envelope);
    expect(h.sendUdpMessage).toHaveBeenCalledWith(['peer-a', 'peer-b'], envelope);
  });

  it('supports direct routing and rejects a spoofed local sender', () => {
    const h = createBridgeHarness();
    const transport = createFree4TalkTransport({
      bridge: h.bridge, localPlayerId: 'local', getRecipients: () => ['peer-a'],
    });
    expect(transport.sendReliable({ ...envelope, senderId: 'spoofed' }, ['peer-b'])).toBe(false);
    expect(transport.sendReliable(envelope, ['peer-b'])).toBe(true);
    expect(h.sendTcpMessage).toHaveBeenCalledWith(['peer-b'], envelope);
  });

  it('uses the host-authenticated sender instead of the payload senderId', () => {
    const h = createBridgeHarness();
    const transport = createFree4TalkTransport({
      bridge: h.bridge, localPlayerId: 'local', getRecipients: () => ['peer-a'],
    });
    const received = vi.fn();
    transport.subscribe(received);
    h.emit({ cmd: 'MESSAGE', from: 'verified-peer', data: { ...envelope, senderId: 'forged-peer' }, raw: {} });
    expect(received).toHaveBeenCalledWith({ ...envelope, senderId: 'verified-peer' });
  });


  it('reports malformed incoming host messages without retaining their payload', () => {
    const h = createBridgeHarness();
    const onDiagnostic = vi.fn();
    const transport = createFree4TalkTransport({
      bridge: h.bridge, localPlayerId: 'local', getRecipients: () => ['peer-a'], onDiagnostic,
    });
    const received = vi.fn();
    transport.subscribe(received);
    h.emit({ cmd: 'MESSAGE', from: 'peer', data: { token: 'private' }, raw: {} });
    expect(received).not.toHaveBeenCalled();
    expect(onDiagnostic).toHaveBeenCalledWith({
      code: 'transport.message_rejected',
      level: 'warning',
      details: { reason: 'invalid_envelope' },
    });
  });

  it('drops malformed messages and supports unsubscribe', () => {
    const h = createBridgeHarness();
    const transport = createFree4TalkTransport({
      bridge: h.bridge, localPlayerId: 'local', getRecipients: () => ['peer-a'],
    });
    const received = vi.fn();
    const unsubscribe = transport.subscribe(received);
    h.emit({ cmd: 'MESSAGE', from: 'peer', data: { type: 'MOVE' }, raw: {} });
    unsubscribe();
    h.emit({ cmd: 'MESSAGE', from: 'peer', data: envelope, raw: {} });
    expect(received).not.toHaveBeenCalled();
  });
});

describe('parseIncomingEnvelope', () => {
  it('rejects invalid sequence and empty session identifiers', () => {
    expect(parseIncomingEnvelope({ ...envelope, sequence: -1 }, 'peer')).toBeNull();
    expect(parseIncomingEnvelope({ ...envelope, sessionId: '' }, 'peer')).toBeNull();
  });
});
