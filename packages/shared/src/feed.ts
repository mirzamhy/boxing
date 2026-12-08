import { bodyView, isPlausible, isTracked, type BodyView } from './body';
import type { Calibration } from './calibration';
import type { PoseFrame } from './pose';
import { createPunchDetector, type PunchEvent } from './punch';

export type DropReason = 'time' | 'implausible';

export interface FeedResult {
  punches: PunchEvent[];
  view: BodyView | null;
  dropped: DropReason | null;
  untrackedMs: number;
}

export interface PlayerFeed {
  accept(f: PoseFrame): FeedResult;
}

// Penyaring frame satu pemain (mekanik bagian 10). Dipakai browser (latihan) dan server (F4).
export function createPlayerFeed(c: Calibration): PlayerFeed {
  const detector = createPunchDetector(c);
  let lastT = -Infinity;
  let lastTrackedT: number | null = null;
  let lastView: BodyView | null = null;
  let untrackedMs = 0;

  return {
    accept(f) {
      if (!Number.isFinite(f.t) || f.t <= lastT) {
        return { punches: [], view: lastView, dropped: 'time', untrackedMs };
      }
      lastT = f.t;
      lastTrackedT ??= f.t;

      if (!isTracked(f)) {
        lastView = null;
        untrackedMs = f.t - lastTrackedT;
        return { punches: [], view: null, dropped: null, untrackedMs };
      }
      lastTrackedT = f.t;
      untrackedMs = 0;

      if (!isPlausible(f, c)) {
        return { punches: [], view: lastView, dropped: 'implausible', untrackedMs };
      }
      lastView = bodyView(f, c);
      return { punches: detector.update(f), view: lastView, dropped: null, untrackedMs };
    },
  };
}
