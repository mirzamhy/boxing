import { JOINTS, type Joint, type JointSample, type PoseFrame } from '../src/pose';

// Pose siap (guard) dengan angka bulat. Lebar bahu gambar 0,20.
// Lengan atas 0,3 m dan lengan bawah 0,3 m, jadi armLength 0,6.
const BASE: Record<Joint, JointSample> = {
  nose:      { ix: 0.50, iy: 0.30, wx:  0.0, wy: 0.65, wz: 0.10, v: 1 },
  lShoulder: { ix: 0.40, iy: 0.40, wx: -0.2, wy: 0.50, wz: 0.00, v: 1 },
  rShoulder: { ix: 0.60, iy: 0.40, wx:  0.2, wy: 0.50, wz: 0.00, v: 1 },
  lElbow:    { ix: 0.38, iy: 0.52, wx: -0.2, wy: 0.20, wz: 0.00, v: 1 },
  rElbow:    { ix: 0.62, iy: 0.52, wx:  0.2, wy: 0.20, wz: 0.00, v: 1 },
  lWrist:    { ix: 0.45, iy: 0.32, wx: -0.2, wy: 0.44, wz: 0.18, v: 1 },
  rWrist:    { ix: 0.55, iy: 0.32, wx:  0.2, wy: 0.44, wz: 0.18, v: 1 },
  lHip:      { ix: 0.43, iy: 0.75, wx: -0.1, wy: 0.00, wz: 0.00, v: 1 },
  rHip:      { ix: 0.57, iy: 0.75, wx:  0.1, wy: 0.00, wz: 0.00, v: 1 },
};

export function neutral(t = 0): PoseFrame {
  const j = {} as Record<Joint, JointSample>;
  for (const k of JOINTS) j[k] = { ...BASE[k] };
  return { t, j };
}

export function setJ(f: PoseFrame, joint: Joint, patch: Partial<JointSample>): PoseFrame {
  f.j[joint] = { ...f.j[joint], ...patch };
  return f;
}

// Jab kanan ke kamera. Siku ikut maju separuh jarak supaya panjang lengan tetap wajar.
export function jab(t: number, wz: number): PoseFrame {
  const f = neutral(t);
  const k = (wz - 0.18) / 0.42;
  setJ(f, 'rElbow', { wy: 0.2 + 0.3 * k, wz: 0.3 * k });
  setJ(f, 'rWrist', { wx: 0.2, wy: 0.44 + 0.06 * k, wz, ix: 0.55 + 0.05 * k, iy: 0.32 + 0.06 * k });
  return f;
}
