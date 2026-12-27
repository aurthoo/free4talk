export interface BootstrapLifecycle {
  isActive(): boolean;
  deactivate(): void;
}

export function createBootstrapLifecycle(): BootstrapLifecycle {
  let active = true;

  return {
    isActive: () => active,
    deactivate: () => {
      active = false;
    },
  };
}
