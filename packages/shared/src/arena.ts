import type { Calibration } from './calibration';
import { dist2, type PoseFrame } from './pose';
import { RULES } from './rules';

// Batas arena (mekanik bagian 2.2). Titik tengahnya posisi saat kalibrasi dan tidak ikut bergeser,
// supaya pemain tidak bisa pelan-pelan berjalan keluar.
export type ArenaIssue = 'kiri' | 'kanan' | 'dekat' | 'jauh';

export interface Arena {
  centerX: number; // gambar
  left: number;
  right: number;
  shoulderImg: number;
}

export interface ArenaStatus {
  issue: ArenaIssue | null; // sedang melewati batas
  out: boolean; // sudah lewat lebih lama dari masa tenggang
}

const A = RULES.arena;

export function createArena(c: Calibration): Arena {
  return {
    centerX: c.noseX,
    left: Math.max(A.frameMargin, c.noseX - A.halfWidth * c.shoulderImg),
    right: Math.min(1 - A.frameMargin, c.noseX + A.halfWidth * c.shoulderImg),
    shoulderImg: c.shoulderImg,
  };
}

export function arenaIssue(f: PoseFrame, a: Arena): ArenaIssue | null {
  const { nose, lShoulder, rShoulder } = f.j;
  if (nose.ix < a.left) return 'kiri';
  if (nose.ix > a.right) return 'kanan';
  const s = dist2(lShoulder, rShoulder);
  // Hidung terlalu dekat tepi atas berarti kepala sudah terpotong.
  if (s > A.maxScale * a.shoulderImg || nose.iy < A.headRoom * a.shoulderImg) return 'dekat';
  if (s < A.minScale * a.shoulderImg) return 'jauh';
  return null;
}

export function createArenaWatch(a: Arena): (f: PoseFrame) => ArenaStatus {
  let since: number | null = null;
  return (f) => {
    const issue = arenaIssue(f, a);
    if (!issue) {
      since = null;
      return { issue: null, out: false };
    }
    since ??= f.t;
    return { issue, out: f.t - since >= A.graceMs };
  };
}
