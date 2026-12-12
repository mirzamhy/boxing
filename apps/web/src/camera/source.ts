import type { PoseFrame } from '@jotos/shared';
import type { SkeletonPoint } from '../game/skeleton';

export interface PoseSource {
  // Frame baru untuk waktu t (ms, performance.now), atau null kalau belum ada gambar baru.
  next(t: number): PoseFrame | null;
  // Titik kerangka dari gambar terakhir, untuk digambar. Kosong kalau tidak ada orang.
  skeleton(): readonly SkeletonPoint[];
  close(): void;
}
