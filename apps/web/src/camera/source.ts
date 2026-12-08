import type { PoseFrame } from '@jotos/shared';

export interface PoseSource {
  // Frame baru untuk waktu t (ms, performance.now), atau null kalau belum ada gambar baru.
  next(t: number): PoseFrame | null;
  close(): void;
}
