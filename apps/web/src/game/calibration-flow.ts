import {
  JOINTS, RULES, calibrate, dist2, isValidCalibration,
  type Calibration, type PoseFrame,
} from '@jotos/shared';

export type CalibStep = 'need-body' | 'too-far' | 'too-near' | 'go-left' | 'go-right' | 'need-guard' | 'holding' | 'done';

export interface CalibStatus {
  step: CalibStep;
  progress: number; // 0 sampai 1
  message: string;
  calib: Calibration | null;
}

export const CALIB_TEXT = {
  'need-body': 'Mundur sedikit, kepala sampai pinggang harus kelihatan.',
  'too-far': 'Maju sedikit, badanmu terlalu kecil di kamera.',
  'too-near': 'Mundur sedikit, badanmu terlalu dekat.',
  'go-left': 'Geser ke kiri sampai di tengah layar.',
  'go-right': 'Geser ke kanan sampai di tengah layar.',
  'need-guard': 'Angkat kedua tangan ke depan dagu, tahan 3 detik.',
  holding: 'Tahan…',
  done: 'Siap!',
  retry: 'Belum pas. Berdiri tegak menghadap kamera, lalu coba lagi.',
} as const;

const RETRY_SHOW_MS = 2000;

// Guard diukur dengan lebar bahu frame itu sendiri karena kalibrasi belum ada.
export function guardPose(f: PoseFrame): boolean {
  const s = dist2(f.j.lShoulder, f.j.rShoulder);
  const shoulderY = (f.j.lShoulder.iy + f.j.rShoulder.iy) / 2;
  return [f.j.lWrist, f.j.rWrist].every(
    (w) => w.iy < shoulderY && dist2(w, f.j.nose) / s <= RULES.defense.guardMaxNoseDist,
  );
}

export interface CalibrationFlow {
  update(f: PoseFrame | null): CalibStatus;
}

export function createCalibrationFlow(): CalibrationFlow {
  let holdStart: number | null = null;
  let frames: PoseFrame[] = [];
  let result: Calibration | null = null;
  let retryUntil = -Infinity;

  const reset = () => {
    holdStart = null;
    frames = [];
  };

  return {
    update(f) {
      if (result) return { step: 'done', progress: 1, message: CALIB_TEXT.done, calib: result };

      const status = (step: CalibStep, progress = 0): CalibStatus => ({
        step,
        progress,
        message: f && f.t < retryUntil && step !== 'done' ? CALIB_TEXT.retry : CALIB_TEXT[step],
        calib: result,
      });

      if (!f || !JOINTS.every((k) => f.j[k].v >= RULES.calib.minVisibility)) {
        reset();
        return status('need-body');
      }
      if (dist2(f.j.lShoulder, f.j.rShoulder) < RULES.calib.minShoulderImg) {
        reset();
        return status('too-far');
      }
      // Arena butuh ruang yang sama di kedua sisi, jadi pemain mulai dekat tengah gambar.
      if (dist2(f.j.lShoulder, f.j.rShoulder) > RULES.calib.maxShoulderImg) {
        reset();
        return status('too-near');
      }
      if (Math.abs(f.j.nose.ix - 0.5) > RULES.calib.maxOffCenter) {
        reset();
        return status(f.j.nose.ix > 0.5 ? 'go-left' : 'go-right');
      }
      if (!guardPose(f)) {
        reset();
        return status('need-guard');
      }

      holdStart ??= f.t;
      frames.push(f);
      const progress = Math.min(1, (f.t - holdStart) / RULES.calib.holdMs);
      if (progress < 1) return status('holding', progress);

      let c: Calibration | null;
      try {
        c = calibrate(frames);
      } catch {
        c = null;
      }
      reset();
      if (!c || !isValidCalibration(c)) {
        retryUntil = f.t + RETRY_SHOW_MS;
        return status('need-guard');
      }
      result = c;
      return { step: 'done', progress: 1, message: CALIB_TEXT.done, calib: result };
    },
  };
}
