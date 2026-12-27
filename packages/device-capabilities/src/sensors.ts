export interface DeviceOrientationReading {
  alpha: number | null;
  beta: number | null;
  gamma: number | null;
  absolute: boolean;
}

export interface DeviceMotionReading {
  acceleration: { x: number | null; y: number | null; z: number | null };
  accelerationIncludingGravity: { x: number | null; y: number | null; z: number | null };
  rotationRate: { alpha: number | null; beta: number | null; gamma: number | null };
  interval: number;
}

/** Subscribe to local orientation readings after requesting permission from a user gesture. */
export function subscribeToDeviceOrientation(
  onReading: (reading: DeviceOrientationReading) => void,
): () => void {
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return () => undefined;
  const handle = (event: DeviceOrientationEvent) => {
    onReading({
      alpha: event.alpha,
      beta: event.beta,
      gamma: event.gamma,
      absolute: event.absolute,
    });
  };
  window.addEventListener('deviceorientation', handle, { passive: true });
  return () => window.removeEventListener('deviceorientation', handle);
}

/** Subscribe to local motion readings after requesting permission from a user gesture. */
export function subscribeToDeviceMotion(
  onReading: (reading: DeviceMotionReading) => void,
): () => void {
  if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) return () => undefined;
  const handle = (event: DeviceMotionEvent) => {
    onReading({
      acceleration: {
        x: event.acceleration?.x ?? null,
        y: event.acceleration?.y ?? null,
        z: event.acceleration?.z ?? null,
      },
      accelerationIncludingGravity: {
        x: event.accelerationIncludingGravity?.x ?? null,
        y: event.accelerationIncludingGravity?.y ?? null,
        z: event.accelerationIncludingGravity?.z ?? null,
      },
      rotationRate: {
        alpha: event.rotationRate?.alpha ?? null,
        beta: event.rotationRate?.beta ?? null,
        gamma: event.rotationRate?.gamma ?? null,
      },
      interval: event.interval,
    });
  };
  window.addEventListener('devicemotion', handle, { passive: true });
  return () => window.removeEventListener('devicemotion', handle);
}
