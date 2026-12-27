import { describe, expect, it } from 'vitest';
import { getDeviceProfile } from './profile';

describe('getDeviceProfile', () => {
  it('detects touch-first devices from pointer and touch-point capabilities', () => {
    expect(getDeviceProfile({
      maxTouchPoints: 0, coarsePointer: true, reducedMotion: false,
      standalone: false, online: true, orientation: 'portrait',
    }).touch).toBe(true);
  });

  it('keeps desktop profiles non-touch when no touch input is available', () => {
    expect(getDeviceProfile({
      maxTouchPoints: 0, coarsePointer: false, reducedMotion: true,
      standalone: false, online: false, orientation: 'landscape',
    }).touch).toBe(false);
  });
});
