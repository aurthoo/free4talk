import { describe, expect, it } from 'vitest';
import { createBootstrapLifecycle } from './bootstrap-lifecycle';

describe('bootstrap lifecycle', () => {
  it('starts active and becomes inactive after cleanup', () => {
    const lifecycle = createBootstrapLifecycle();

    expect(lifecycle.isActive()).toBe(true);
    lifecycle.deactivate();
    expect(lifecycle.isActive()).toBe(false);
  });

  it('keeps queued callbacks inert after cleanup', () => {
    const lifecycle = createBootstrapLifecycle();
    const handleQueuedEvent = (handler: () => void) => {
      if (lifecycle.isActive()) handler();
    };
    const handler = () => calls++;
    let calls = 0;

    lifecycle.deactivate();
    handleQueuedEvent(handler);

    expect(calls).toBe(0);
  });

  it('does not reactivate after repeated cleanup', () => {
    const lifecycle = createBootstrapLifecycle();

    lifecycle.deactivate();
    lifecycle.deactivate();

    expect(lifecycle.isActive()).toBe(false);
  });
});
