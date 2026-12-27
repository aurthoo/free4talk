import { useEffect, useState } from 'react';
import { getDeviceProfile, type DeviceProfile } from './profile';

type SensorPermission = 'granted' | 'denied';
type PermissionSensor = { requestPermission?: () => Promise<SensorPermission> };

export interface DeviceCapabilities extends DeviceProfile {
  vibration: boolean;
  deviceOrientation: boolean;
  deviceMotion: boolean;
  vibrate: (pattern?: number | number[]) => boolean;
  requestMotionPermission: () => Promise<boolean>;
}

const initialProfile: DeviceProfile = {
  maxTouchPoints: 0,
  coarsePointer: false,
  reducedMotion: false,
  standalone: false,
  online: true,
  orientation: 'landscape',
  touch: false,
};

function readProfile(): DeviceProfile {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return initialProfile;
  const standalone = window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return getDeviceProfile({
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    coarsePointer: window.matchMedia('(pointer: coarse)').matches,
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    standalone,
    online: navigator.onLine,
    orientation: window.matchMedia('(orientation: portrait)').matches ? 'portrait' : 'landscape',
  });
}

export function useDeviceCapabilities(): DeviceCapabilities {
  const [profile, setProfile] = useState<DeviceProfile>(readProfile);

  useEffect(() => {
    const update = () => setProfile(readProfile());
    const media = [
      window.matchMedia('(pointer: coarse)'),
      window.matchMedia('(prefers-reduced-motion: reduce)'),
      window.matchMedia('(orientation: portrait)'),
      window.matchMedia('(display-mode: standalone)'),
    ];
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    media.forEach((query) => query.addEventListener('change', update));
    update();
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
      media.forEach((query) => query.removeEventListener('change', update));
    };
  }, []);

  const vibrate = (pattern: number | number[] = 12) => {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
    return navigator.vibrate(pattern);
  };

  const requestMotionPermission = async () => {
    if (typeof window === 'undefined') return false;
    const sensorWindow = window as Window & {
      DeviceOrientationEvent?: PermissionSensor;
      DeviceMotionEvent?: PermissionSensor;
    };
    if (!sensorWindow.DeviceOrientationEvent && !sensorWindow.DeviceMotionEvent) return false;
    try {
      const permissions = await Promise.all([
        sensorWindow.DeviceOrientationEvent?.requestPermission
          ? sensorWindow.DeviceOrientationEvent.requestPermission()
          : Promise.resolve('granted' as const),
        sensorWindow.DeviceMotionEvent?.requestPermission
          ? sensorWindow.DeviceMotionEvent.requestPermission()
          : Promise.resolve('granted' as const),
      ]);
      return permissions.every((permission) => permission === 'granted');
    } catch {
      return false;
    }
  };

  return {
    ...profile,
    vibration: typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function',
    deviceOrientation: typeof window !== 'undefined' && 'DeviceOrientationEvent' in window,
    deviceMotion: typeof window !== 'undefined' && 'DeviceMotionEvent' in window,
    vibrate,
    requestMotionPermission,
  };
}
