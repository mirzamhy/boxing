import { JOINTS, type Joint, type JointSample, type PoseFrame, type PunchKind } from '@jotos/shared';
import { skeletonFromFrame, type SkeletonPoint } from '../game/skeleton';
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

// Tiap siklus memakai satu jenis pukulan tangan kanan. Hook dan uppercut menurunkan guard, jadi
// selalu diselingi dua siklus jab supaya kalibrasi 3 detik tetap bisa selesai kapan saja.
const DEMO_PUNCHES: readonly PunchKind[] = ['straight', 'straight', 'hook', 'straight', 'straight', 'uppercut'];

// Titik kunci pergelangan kanan untuk pukulan melengkung: [ms, ix, iy].
const CURVES: Record<'hook' | 'uppercut', ReadonlyArray<readonly [number, number, number]>> = {
  hook: [[400, 0.55, 0.32], [600, 0.8, 0.38], [750, 0.45, 0.3], [850, 0.45, 0.3], [1000, 0.55, 0.32]],
  uppercut: [[400, 0.55, 0.32], [600, 0.6, 0.8], [750, 0.55, 0.22], [850, 0.55, 0.22], [1000, 0.55, 0.32]],
};

function applyCurve(j: Record<Joint, JointSample>, kind: 'hook' | 'uppercut', c: number): void {
  const keys = CURVES[kind];
  const i = keys.findIndex((k, n) => n + 1 < keys.length && c >= k[0] && c < keys[n + 1]![0]);
  if (i < 0) return;
  const [t0, x0, y0] = keys[i]!;
  const [t1, x1, y1] = keys[i + 1]!;
  const k = (c - t0) / (t1 - t0);
  const ix = lerp(x0, x1, k);
  const iy = lerp(y0, y1, k);
  // Siku menekuk sekitar 100 derajat di ruang dunia.
  j.rElbow = { ...j.rElbow, ix: 0.62 + (ix - 0.55) / 2, iy: 0.52 + (iy - 0.32) / 4, wx: 0.45, wy: 0.5, wz: 0.1 };
  j.rWrist = { ...j.rWrist, ix, iy, wx: 0.4, wy: 0.5, wz: 0.39 };
}

export function demoFrame(ms: number): PoseFrame {
  const j = {} as Record<Joint, JointSample>;
  for (const k of JOINTS) j[k] = { ...BASE[k] };

  if (ms >= DEMO_WARMUP_MS) {
    const c = (ms - DEMO_WARMUP_MS) % CYCLE_MS;
    const kind = DEMO_PUNCHES[Math.floor((ms - DEMO_WARMUP_MS) / CYCLE_MS) % DEMO_PUNCHES.length]!;
    if (kind !== 'straight') applyCurve(j, kind, c);
    const k = kind === 'straight' ? jabAmount(c) : 0;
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
  let points: SkeletonPoint[] = [];
  return {
    next(t) {
      t0 ??= t;
      const f = { ...demoFrame(t - t0), t };
      points = skeletonFromFrame(f);
      return f;
    },
    skeleton: () => points,
    close() {},
  };
}
