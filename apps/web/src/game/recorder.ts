import type { Calibration, PoseFrame } from '@jotos/shared';

export interface Recording {
  version: 1;
  calib: Calibration | null;
  frames: PoseFrame[];
}

export interface Recorder {
  readonly active: boolean;
  start(t: number): void;
  // true kalau rekaman sudah mencapai batas waktu dan siap diambil dengan finish().
  push(f: PoseFrame): boolean;
  finish(calib: Calibration | null): Recording;
}

export function createRecorder(maxMs: number): Recorder {
  let startT: number | null = null;
  let frames: PoseFrame[] = [];
  return {
    get active() {
      return startT !== null;
    },
    start(t) {
      startT = t;
      frames = [];
    },
    push(f) {
      if (startT === null || f.t < startT) return false;
      frames.push(f);
      return f.t - startT >= maxMs;
    },
    finish(calib) {
      const rec: Recording = { version: 1, calib, frames };
      startT = null;
      frames = [];
      return rec;
    },
  };
}
