export const JOINTS = [
  'nose', 'lShoulder', 'rShoulder', 'lElbow', 'rElbow', 'lWrist', 'rWrist', 'lHip', 'rHip',
] as const;

export type Joint = (typeof JOINTS)[number];

export interface JointSample {
  ix: number; // gambar 0..1, naik ke kanan pemain
  iy: number; // gambar, satuan lebar gambar (0 sampai tinggi/lebar), naik ke bawah
  wx: number; // dunia meter, ke kanan pemain
  wy: number; // dunia meter, ke atas
  wz: number; // dunia meter, ke depan (arah kamera)
  v: number;  // keyakinan terlihat 0..1
}

export interface PoseFrame {
  t: number;
  j: Record<Joint, JointSample>;
}

export type Side = 'left' | 'right';

export const ARM: Record<Side, { shoulder: Joint; elbow: Joint; wrist: Joint }> = {
  left: { shoulder: 'lShoulder', elbow: 'lElbow', wrist: 'lWrist' },
  right: { shoulder: 'rShoulder', elbow: 'rElbow', wrist: 'rWrist' },
};

export function dist2(a: JointSample, b: JointSample): number {
  return Math.hypot(a.ix - b.ix, a.iy - b.iy);
}

export function dist3(a: JointSample, b: JointSample): number {
  return Math.hypot(a.wx - b.wx, a.wy - b.wy, a.wz - b.wz);
}

export function elbowAngle(f: PoseFrame, side: Side): number {
  const { shoulder, elbow, wrist } = ARM[side];
  const e = f.j[elbow];
  const s = f.j[shoulder];
  const w = f.j[wrist];
  const ax = s.wx - e.wx, ay = s.wy - e.wy, az = s.wz - e.wz;
  const bx = w.wx - e.wx, by = w.wy - e.wy, bz = w.wz - e.wz;
  const la = Math.hypot(ax, ay, az);
  const lb = Math.hypot(bx, by, bz);
  if (la === 0 || lb === 0) return 0;
  const cos = (ax * bx + ay * by + az * bz) / (la * lb);
  return (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI;
}
