import type { PlayerId } from '@free4talk/game-sdk';

export interface GameEnvelope<TPayload = unknown> {
  readonly protocolVersion: 1;
  readonly sessionId: string;
  readonly messageId: string;
  readonly sequence: number;
  readonly senderId: PlayerId;
  readonly type: string;
  readonly payload: TPayload;
  readonly sentAt: number;
}

export interface GameTransport {
  sendReliable<T>(message: GameEnvelope<T>, to?: readonly PlayerId[]): boolean;
  sendEphemeral<T>(message: GameEnvelope<T>, to?: readonly PlayerId[]): boolean;
  subscribe(handler: (message: GameEnvelope) => void): () => void;
}

export interface SessionSnapshot<TState> {
  readonly sessionId: string;
  readonly revision: number;
  readonly ownerId: PlayerId;
  readonly state: TState;
}

/**
 * Transport-independent contract only. A Free4Talk transport adapter must map this
 * contract to the exact MESSAGE envelope documented by the host protocol.
 */
export interface MultiplayerSession<TState, TAction> {
  getSnapshot(): SessionSnapshot<TState>;
  dispatch(action: TAction): void;
  subscribe(listener: (snapshot: SessionSnapshot<TState>) => void): () => void;
}

export * from './free4talk-transport';
export * from './session';
