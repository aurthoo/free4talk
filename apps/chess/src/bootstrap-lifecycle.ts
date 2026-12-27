export interface ChessBootstrapLifecycle {
  isActive(): boolean;
  deactivate(): void;
}

export function createChessBootstrapLifecycle(): ChessBootstrapLifecycle {
  let active = true;

  return {
    isActive: () => active,
    deactivate: () => {
      active = false;
    },
  };
}
