import { describe, expect, it } from 'vitest';
import { createChessBootstrapLifecycle } from './bootstrap-lifecycle';

describe('Chess bootstrap lifecycle', () => {
  it('invalidates callbacks queued by a completed room lifecycle', () => {
    const lifecycle = createChessBootstrapLifecycle();
    expect(lifecycle.isActive()).toBe(true);
    lifecycle.deactivate();
    expect(lifecycle.isActive()).toBe(false);
  });

  it('keeps deactivation idempotent', () => {
    const lifecycle = createChessBootstrapLifecycle();
    lifecycle.deactivate();
    lifecycle.deactivate();
    expect(lifecycle.isActive()).toBe(false);
  });
});
