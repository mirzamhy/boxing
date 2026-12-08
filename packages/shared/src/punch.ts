import type { Calibration } from './calibration';
import { ARM, dist3, elbowAngle, type JointSample, type PoseFrame, type Side } from './pose';
import { RULES } from './rules';

export type PunchKind = 'straight' | 'hook' | 'uppercut';

export interface PunchEvent {
  hand: Side;
  kind: PunchKind;
  t: number;
  power: number; // 0,5 sampai 1
  aimX: number;  // S, positif = sisi kanan penyerang
  aimY: number;  // S, positif = di atas garis bahu
}

export interface PunchDetector {
  update(f: PoseFrame): PunchEvent[];
}

interface Sample { t: number; ext: number; x: number; y: number }
interface HandState { history: Sample[]; armed: boolean; lastFire: number; armedAt: number }
interface Detected { kind: PunchKind; power: number }

const P = RULES.punch;

function clampPower(x: number): number {
  return Math.min(1, Math.max(P.minPower, x));
}

export function createPunchDetector(c: Calibration): PunchDetector {
  const hands: Record<Side, HandState> = {
    left: { history: [], armed: true, lastFire: -Infinity, armedAt: -Infinity },
    right: { history: [], armed: true, lastFire: -Infinity, armedAt: -Infinity },
  };

  function detectStraight(h: HandState, ext: number, angle: number, t: number): Detected | null {
    if (ext < P.straightExt || angle < P.straightMinAngle) return null;
    let low: Sample | null = null;
    for (const s of h.history) {
      if (s.t >= t || t - s.t > P.straightWindowMs) continue;
      if (!low || s.ext < low.ext) low = s;
    }
    if (!low || low.ext > P.straightStartExt) return null;
    const speed = (ext - low.ext) / ((t - low.t) / 1000);
    return { kind: 'straight', power: clampPower(speed / P.straightRefSpeed) };
  }

  function detectCurve(
    side: Side, h: HandState, wrist: JointSample, angle: number, t: number,
  ): Detected | null {
    if (angle < P.curveMinAngle || angle > P.curveMaxAngle) return null;
    let best: Sample | null = null;
    let bestD = 0;
    let bestDx = 0;
    let bestDy = 0;
    for (const s of h.history) {
      if (s.t >= t || s.t < h.armedAt || t - s.t > P.curveWindowMs) continue;
      const dx = (wrist.ix - s.x) / c.shoulderImg;
      const dy = -(wrist.iy - s.y) / c.shoulderImg;
      const d = Math.hypot(dx, dy);
      if (d > bestD) { best = s; bestD = d; bestDx = dx; bestDy = dy; }
    }
    if (!best || bestD < P.curveMinTravel) return null;

    const power = clampPower(bestD / ((t - best.t) / 1000) / P.curveRefSpeed);
    if (bestDy > Math.abs(bestDx)) return { kind: 'uppercut', power };
    if (Math.abs(bestDx) < Math.abs(bestDy)) return null;
    const towardCenter = side === 'right' ? bestDx < 0 : bestDx > 0;
    return towardCenter ? { kind: 'hook', power } : null;
  }

  function step(side: Side, f: PoseFrame): PunchEvent | null {
    const h = hands[side];
    const a = ARM[side];
    const wrist = f.j[a.wrist];
    const ext = dist3(wrist, f.j[a.shoulder]) / c.armLength;

    h.history.push({ t: f.t, ext, x: wrist.ix, y: wrist.iy });
    h.history = h.history.filter((s) => f.t - s.t <= P.historyMs);

    if (!h.armed) {
      if (f.t - h.lastFire >= P.rearmMs && ext <= P.rearmExt) {
        h.armed = true;
        h.armedAt = f.t;
      }
      else return null;
    }

    const angle = elbowAngle(f, side);
    const hit = detectStraight(h, ext, angle, f.t) ?? detectCurve(side, h, wrist, angle, f.t);
    if (!hit) return null;

    h.armed = false;
    h.lastFire = f.t;
    h.history = [];

    const midX = (f.j.lShoulder.ix + f.j.rShoulder.ix) / 2;
    const midY = (f.j.lShoulder.iy + f.j.rShoulder.iy) / 2;
    return {
      hand: side,
      kind: hit.kind,
      t: f.t,
      power: hit.power,
      aimX: (wrist.ix - midX) / c.shoulderImg,
      aimY: -(wrist.iy - midY) / c.shoulderImg,
    };
  }

  return {
    update(f) {
      const out: PunchEvent[] = [];
      for (const side of ['left', 'right'] as const) {
        const e = step(side, f);
        if (e) out.push(e);
      }
      return out;
    },
  };
}
