export interface DeviceProfileInput {
  maxTouchPoints: number;
  coarsePointer: boolean;
  reducedMotion: boolean;
  standalone: boolean;
  online: boolean;
  orientation: 'portrait' | 'landscape';
}

export interface DeviceProfile extends DeviceProfileInput {
  touch: boolean;
}

export function getDeviceProfile(input: DeviceProfileInput): DeviceProfile {
  return { ...input, touch: input.maxTouchPoints > 0 || input.coarsePointer };
}
