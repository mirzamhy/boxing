import { ARM, JOINTS, dist2, dist3, type PoseFrame, type Side } from './pose';
import { RULES } from './rules';

export interface Calibration {
  shoulderImg: number; // satu S dalam satuan gambar
  noseX: number;
  noseY: number;
  upperArm: number; // meter
  foreArm: number;  // meter
  armLength: number; // upperArm + foreArm
}

export function isValidCalibration(c: Calibration): boolean {
  const C = RULES.calib;
  const finite = [c.shoulderImg, c.noseX, c.noseY, c.upperArm, c.foreArm, c.armLength].every(Number.isFinite);
  const seg = (x: number) => x >= C.minSegment && x <= C.maxSegment;
  return finite && c.shoulderImg >= C.minShoulderImg && seg(c.upperArm) && seg(c.foreArm);
}

export function calibrate(frames: PoseFrame[]): Calibration {
  const good = frames.filter((f) => JOINTS.every((k) => f.j[k].v >= RULES.calib.minVisibility));
  if (good.length === 0) throw new Error('NO_VALID_FRAMES');

  const avg = (fn: (f: PoseFrame) => number) =>
    good.reduce((sum, f) => sum + fn(f), 0) / good.length;
  const seg = (f: PoseFrame, side: Side, part: 'upper' | 'fore') => {
    const a = ARM[side];
    return part === 'upper'
      ? dist3(f.j[a.shoulder], f.j[a.elbow])
      : dist3(f.j[a.elbow], f.j[a.wrist]);
  };

  const upperArm = avg((f) => (seg(f, 'left', 'upper') + seg(f, 'right', 'upper')) / 2);
  const foreArm = avg((f) => (seg(f, 'left', 'fore') + seg(f, 'right', 'fore')) / 2);

  const result: Calibration = {
    shoulderImg: avg((f) => dist2(f.j.lShoulder, f.j.rShoulder)),
    noseX: avg((f) => f.j.nose.ix),
    noseY: avg((f) => f.j.nose.iy),
    upperArm,
    foreArm,
    armLength: upperArm + foreArm,
  };
  if (!isValidCalibration(result)) throw new Error('BAD_CALIBRATION');
  return result;
}
