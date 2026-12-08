import type { Calibration } from './calibration';
import { ARM, dist2, dist3, type PoseFrame, type Side } from './pose';
import { RULES } from './rules';

export interface BodyView {
  head: { x: number; y: number };
  guard: boolean;
}

export function headOffset(f: PoseFrame, c: Calibration): { x: number; y: number } {
  return {
    x: (f.j.nose.ix - c.noseX) / c.shoulderImg,
    y: -(f.j.nose.iy - c.noseY) / c.shoulderImg,
  };
}

export function isGuard(f: PoseFrame, c: Calibration): boolean {
  const shoulderY = (f.j.lShoulder.iy + f.j.rShoulder.iy) / 2;
  return [f.j.lWrist, f.j.rWrist].every(
    (w) =>
      w.iy < shoulderY &&
      dist2(w, f.j.nose) / c.shoulderImg <= RULES.defense.guardMaxNoseDist,
  );
}

export function bodyView(f: PoseFrame, c: Calibration): BodyView {
  return { head: headOffset(f, c), guard: isGuard(f, c) };
}

export function isTracked(f: PoseFrame): boolean {
  const min = RULES.calib.minVisibility;
  return f.j.nose.v >= min && f.j.lShoulder.v >= min && f.j.rShoulder.v >= min;
}

export function isPlausible(f: PoseFrame, c: Calibration): boolean {
  const k = RULES.defense.plausibleFactor;
  return (['left', 'right'] as Side[]).every((side) => {
    const a = ARM[side];
    return (
      dist3(f.j[a.shoulder], f.j[a.elbow]) <= c.upperArm * k &&
      dist3(f.j[a.elbow], f.j[a.wrist]) <= c.foreArm * k
    );
  });
}
