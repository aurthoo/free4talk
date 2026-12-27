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
 * Shared envelope and transport contract. The concrete Free4Talk adapter is exported
 * below and keeps host-specific serialization outside game packages.
 */
export interface MultiplayerSession<TState, TAction> {
  getSnapshot(): SessionSnapshot<TState>;
  dispatch(action: TAction): void;
  requestSnapshot(): boolean;
  isSynchronized(): boolean;
  isSynchronizing(): boolean;
  subscribeSynchronization(listener: (synchronizing: boolean) => void): () => void;
  subscribe(listener: (snapshot: SessionSnapshot<TState>) => void): () => void;
}

export * from './free4talk-transport';
export * from './session';

export * from './room-generation';

export * from './diagnostics';
