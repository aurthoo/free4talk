import { describe, expect, it, vi } from 'vitest';
import { sendBootstrapMessage } from './bootstrap-transport';

describe('sendBootstrapMessage', () => {
  it('returns true without reporting when the bridge accepts the message', () => {
    const onFailure = vi.fn();

    expect(sendBootstrapMessage(() => true, onFailure)).toBe(true);
    expect(onFailure).not.toHaveBeenCalled();
  });

  it('reports a failed send when the bridge returns false', () => {
    const onFailure = vi.fn();

    expect(sendBootstrapMessage(() => false, onFailure)).toBe(false);
    expect(onFailure).toHaveBeenCalledOnce();
  });

  it('contains bridge exceptions and reports the failed send', () => {
    const onFailure = vi.fn();

    expect(sendBootstrapMessage(() => { throw new Error('bridge unavailable'); }, onFailure)).toBe(false);
    expect(onFailure).toHaveBeenCalledOnce();
  });
});
