import { createArena, createArenaWatch, type Arena, type ArenaStatus } from './arena';
import { bodyView, isPlausible, isTracked, type BodyView } from './body';
import type { Calibration } from './calibration';
import { dist2, type PoseFrame } from './pose';
import { createPunchDetector, type PunchEvent } from './punch';
import { RULES } from './rules';

export type DropReason = 'time' | 'implausible';

export interface FeedResult {
  punches: PunchEvent[];
  view: BodyView | null;
  dropped: DropReason | null;
  untrackedMs: number;
  arena: ArenaStatus; // keluar arena: view kosong dan pukulan tidak dihitung
}

// Menggeser posisi netral ke posisi pemain sekarang. Cepat di dekat netral, lambat saat kepala sedang
// jauh, supaya slip atau duck sebentar tidak dianggap posisi berdiri yang baru.
export function followNeutral(c: Calibration, f: PoseFrame, dtMs: number): void {
  const N = RULES.neutral;
  const dt = Math.min(dtMs, N.maxStepMs);
  const far = Math.hypot(f.j.nose.ix - c.noseX, f.j.nose.iy - c.noseY) / c.shoulderImg > N.deadZone;
  const k = 1 - Math.exp(-dt / (far ? N.farMs : N.nearMs));
  c.noseX += k * (f.j.nose.ix - c.noseX);
  c.noseY += k * (f.j.nose.iy - c.noseY);
  const s = Math.max(RULES.calib.minShoulderImg, dist2(f.j.lShoulder, f.j.rShoulder));
  c.shoulderImg += (1 - Math.exp(-dt / N.farMs)) * (s - c.shoulderImg);
}

export interface PlayerFeed {
  // Kalibrasi yang sedang dipakai; posisi netral dan ukuran badan di dalamnya mengikuti pemain.
  readonly calib: Calibration;
  readonly arena: Arena;
  accept(f: PoseFrame): FeedResult;
}

// Penyaring frame satu pemain (mekanik bagian 10). Dipakai browser (latihan) dan server (F4).
export function createPlayerFeed(initial: Calibration): PlayerFeed {
  const c: Calibration = { ...initial };
  const detector = createPunchDetector(c);
  const arena = createArena(initial);
  const watch = createArenaWatch(arena);
  const reach = RULES.arena.neutralMax * arena.shoulderImg;
  let status: ArenaStatus = { issue: null, out: false };
  let lastT = -Infinity;
  let lastTrackedT: number | null = null;
  let lastView: BodyView | null = null;
  let untrackedMs = 0;

  return {
    calib: c,
    arena,
    accept(f) {
      if (!Number.isFinite(f.t) || f.t <= lastT) {
        return { punches: [], view: lastView, dropped: 'time', untrackedMs, arena: status };
      }
      const dt = Number.isFinite(lastT) ? f.t - lastT : 0;
      lastT = f.t;
      lastTrackedT ??= f.t;

      if (!isTracked(f)) {
        lastView = null;
        untrackedMs = f.t - lastTrackedT;
        return { punches: [], view: null, dropped: null, untrackedMs, arena: status };
      }
      lastTrackedT = f.t;
      untrackedMs = 0;

      if (!isPlausible(f, c)) {
        return { punches: [], view: lastView, dropped: 'implausible', untrackedMs, arena: status };
      }
      status = watch(f);
      const punches = detector.update(f);
      if (status.out) {
        lastView = null;
        return { punches: [], view: null, dropped: null, untrackedMs, arena: status };
      }
      lastView = bodyView(f, c);
      followNeutral(c, f, dt);
      c.noseX = Math.min(arena.centerX + reach, Math.max(arena.centerX - reach, c.noseX));
      return { punches, view: lastView, dropped: null, untrackedMs, arena: status };
    },
  };
}
