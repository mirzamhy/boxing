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

// Guard dinilai per tangan supaya layar bisa menunjukkan tangan mana yang turun.
export function guardHands(f: PoseFrame, c: Calibration): Record<Side, boolean> {
  const shoulderY = (f.j.lShoulder.iy + f.j.rShoulder.iy) / 2;
  const up = (side: Side) => {
    const w = f.j[ARM[side].wrist];
    return w.iy < shoulderY && dist2(w, f.j.nose) / c.shoulderImg <= RULES.defense.guardMaxNoseDist;
  };
  return { left: up('left'), right: up('right') };
}

export function isGuard(f: PoseFrame, c: Calibration): boolean {
  const g = guardHands(f, c);
  return g.left && g.right;
}

export function bodyView(f: PoseFrame, c: Calibration): BodyView {
  return { head: headOffset(f, c), guard: isGuard(f, c) };
}

export function isTracked(f: PoseFrame): boolean {
  const min = RULES.calib.minVisibility;
  return f.j.nose.v >= min && f.j.lShoulder.v >= min && f.j.rShoulder.v >= min;
}

export function isPlausible(f: PoseFrame, c: Calibration): boolean {
  // Lengan sering terukur terlalu pendek saat kalibrasi (menekuk ke arah kamera), jadi batasnya punya lantai.
  const D = RULES.defense;
  const limit = (segment: number) => Math.max(segment * D.plausibleFactor, D.plausibleMinLimit);
  return (['left', 'right'] as Side[]).every((side) => {
    const a = ARM[side];
    return (
      dist3(f.j[a.shoulder], f.j[a.elbow]) <= limit(c.upperArm) &&
      dist3(f.j[a.elbow], f.j[a.wrist]) <= limit(c.foreArm)
    );
  });
}
