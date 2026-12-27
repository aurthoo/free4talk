export type PlayerId = string;
export type GameMode = 'single-player' | 'multiplayer';
export type GameStatus = 'waiting' | 'playing' | 'won' | 'draw' | 'finished';

export interface GameCapabilities {
  readonly singlePlayer: boolean;
  readonly multiplayer: boolean;
  readonly touch: boolean;
  readonly offline: boolean;
}

export interface GameMetadata {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly version: string;
  readonly categories: readonly string[];
  readonly capabilities: GameCapabilities;
}

export interface GameContext {
  readonly mode: GameMode;
  readonly localPlayerId: PlayerId;
  readonly players: readonly { readonly id: PlayerId; readonly displayName: string }[];
  readonly reducedMotion: boolean;
}

export interface GameDefinition<TState, TAction> {
  readonly metadata: GameMetadata;
  createInitialState(context: GameContext): TState;
  reduce(state: TState, action: TAction, context: GameContext): TState;
  isTerminal(state: TState): boolean;
}
