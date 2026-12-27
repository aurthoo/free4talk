import type { PlayerId } from '@free4talk/game-sdk';
import type { Free4TalkHostEvent } from '@free4talk/free4talk-bridge';
import type { GameEnvelope, GameTransport } from './index';
import type { MultiplayerDiagnosticSink } from './diagnostics';

export interface Free4TalkTransportBridge {
  sendTcpMessage(to: string | readonly string[], data: unknown): boolean;
  sendUdpMessage(to: string | readonly string[], data: unknown): boolean;
  subscribe(handler: (event: Free4TalkHostEvent) => void): () => void;
}

export interface Free4TalkTransportOptions {
  readonly bridge: Free4TalkTransportBridge;
  readonly localPlayerId: PlayerId;
  readonly getRecipients: () => readonly PlayerId[];
  readonly onDiagnostic?: MultiplayerDiagnosticSink;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseIncomingEnvelope(value: unknown, authenticatedSenderId: PlayerId): GameEnvelope | null {
  if (!isRecord(value) || !authenticatedSenderId.trim()) return null;
  if (
    value.protocolVersion !== 1 ||
    typeof value.sessionId !== 'string' || value.sessionId.length === 0 ||
    typeof value.messageId !== 'string' || value.messageId.length === 0 ||
    !Number.isSafeInteger(value.sequence) || (value.sequence as number) < 0 ||
    typeof value.type !== 'string' || value.type.length === 0 ||
    typeof value.sentAt !== 'number' || !Number.isFinite(value.sentAt) ||
    !Object.hasOwn(value, 'payload')
  ) return null;

  return {
    protocolVersion: 1,
    sessionId: value.sessionId,
    messageId: value.messageId,
    sequence: value.sequence as number,
    senderId: authenticatedSenderId,
    type: value.type,
    payload: value.payload,
    sentAt: value.sentAt,
  };
}

/** Maps verified Free4Talk host messages to the game transport contract. */
export function createFree4TalkTransport(options: Free4TalkTransportOptions): GameTransport {
  const recipients = (explicit?: readonly PlayerId[]) => {
    const source = explicit ?? options.getRecipients();
    return [...new Set(source.filter((id) => id.trim() && id !== options.localPlayerId))];
  };

  const send = <T>(message: GameEnvelope<T>, protocol: 'TCP' | 'UDP', to?: readonly PlayerId[]) => {
    if (message.senderId !== options.localPlayerId) {
      options.onDiagnostic?.({ code: 'transport.message_rejected', level: 'warning', details: { reason: 'sender_mismatch' } });
      return false;
    }
    const targetIds = recipients(to);
    if (targetIds.length === 0) {
      options.onDiagnostic?.({ code: 'transport.send_failed', level: 'warning', details: { reason: 'no_recipients', protocol } });
      return false;
    }
    const sent = protocol === 'TCP'
      ? options.bridge.sendTcpMessage(targetIds, message)
      : options.bridge.sendUdpMessage(targetIds, message);
    if (!sent) options.onDiagnostic?.({ code: 'transport.send_failed', level: 'error', details: { protocol, recipientCount: targetIds.length } });
    return sent;
  };

  return {
    sendReliable<T>(message: GameEnvelope<T>, to?: readonly PlayerId[]) {
      return send(message, 'TCP', to);
    },
    sendEphemeral<T>(message: GameEnvelope<T>, to?: readonly PlayerId[]) {
      return send(message, 'UDP', to);
    },
    subscribe(handler) {
      return options.bridge.subscribe((event) => {
        if (event.cmd !== 'MESSAGE' || !event.from || event.data === undefined) return;
        const envelope = parseIncomingEnvelope(event.data, event.from);
        if (envelope) handler(envelope);
        else options.onDiagnostic?.({ code: 'transport.message_rejected', level: 'warning', details: { reason: 'invalid_envelope' } });
      });
    },
  };
}
