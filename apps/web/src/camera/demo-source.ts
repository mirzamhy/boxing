import { JOINTS, type Joint, type JointSample, type PoseFrame } from '@jotos/shared';
import type { PoseSource } from './source';

// Posisi siap yang sama dengan pose netral di tes packages/shared.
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

// Demo = gambar 16:9, jadi tinggi = 9/16 lebar. BASE ditulis sebagai pecahan tinggi,
// lalu iy dikali DEMO_ASPECT supaya satuannya sama dengan ix (lebar gambar).
export const DEMO_ASPECT = 9 / 16;
export const DEMO_WARMUP_MS = 4000;
const CYCLE_MS = 2000;
const SLIP_JOINTS: readonly Joint[] = ['nose', 'lShoulder', 'rShoulder', 'lElbow', 'rElbow', 'lWrist', 'rWrist'];

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

// 0 = guard, 1 = lengan kanan lurus ke kamera.
function jabAmount(c: number): number {
  if (c < 600 || c >= 1000) return 0;
  if (c < 700) return (c - 600) / 100;
  if (c < 900) return 1;
  return 1 - (c - 900) / 100;
}

export function demoFrame(ms: number): PoseFrame {
  const j = {} as Record<Joint, JointSample>;
  for (const k of JOINTS) j[k] = { ...BASE[k] };

  if (ms >= DEMO_WARMUP_MS) {
    const c = (ms - DEMO_WARMUP_MS) % CYCLE_MS;
    const k = jabAmount(c);
    if (k > 0) {
      j.rElbow = { ...j.rElbow, wy: lerp(0.2, 0.5, k), wz: lerp(0, 0.3, k) };
      j.rWrist = {
        ...j.rWrist,
        ix: lerp(0.55, 0.6, k),
        iy: lerp(0.32, 0.38, k),
        wy: lerp(0.44, 0.5, k),
        wz: lerp(0.18, 0.6, k),
      };
    }
    // Slip: kepala dan seluruh badan atas bergeser ke kanan bersama, pinggul tetap.
    if (c >= 1200 && c < 1800) {
      for (const n of SLIP_JOINTS) j[n] = { ...j[n], ix: j[n].ix + 0.14 };
    }
  }
  for (const k of JOINTS) j[k] = { ...j[k], iy: j[k].iy * DEMO_ASPECT };
  return { t: ms, j };
}

export function createDemoSource(): PoseSource {
  let t0: number | null = null;
  return {
    next(t) {
      t0 ??= t;
      return { ...demoFrame(t - t0), t };
    },
    close() {},
  };
}
