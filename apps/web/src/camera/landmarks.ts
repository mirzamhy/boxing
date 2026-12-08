import { JOINTS, type Joint, type JointSample, type PoseFrame } from '@jotos/shared';

// Bentuk titik MediaPipe (NormalizedLandmark / Landmark), ditulis ulang supaya modul ini
// tidak meng-import MediaPipe dan bisa diuji di Node.
export interface Landmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export const MP_INDEX: Record<Joint, number> = {
  nose: 0,
  lShoulder: 11,
  rShoulder: 12,
  lElbow: 13,
  rElbow: 14,
  lWrist: 15,
  rWrist: 16,
  lHip: 23,
  rHip: 24,
};

const NEEDED = Math.max(...Object.values(MP_INDEX)) + 1;

export function toPoseFrame(
  t: number,
  img: readonly Landmark[] | undefined,
  world: readonly Landmark[] | undefined,
): PoseFrame | null {
  if (!img || !world || img.length < NEEDED || world.length < NEEDED) return null;
  const j = {} as Record<Joint, JointSample>;
  for (const k of JOINTS) {
    const i = img[MP_INDEX[k]]!;
    const w = world[MP_INDEX[k]]!;
    j[k] = { ix: 1 - i.x, iy: i.y, wx: -w.x, wy: -w.y, wz: -w.z, v: i.visibility ?? 0 };
  }
  return { t, j };
}
