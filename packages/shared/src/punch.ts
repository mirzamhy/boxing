import type { Calibration } from './calibration';
import { ARM, dist2, dist3, elbowAngle, type PoseFrame, type Side } from './pose';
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

// x dan y: posisi pergelangan terhadap tengah bahu dalam S, y positif = naik.
// sx dan sy: pergelangan terhadap bahunya sendiri, sx positif = menjauhi badan. ey: tinggi siku terhadap bahu.
interface Sample { t: number; ext: number; x: number; y: number; sx: number; sy: number; ey: number }
interface HandState {
  history: Sample[];
  armed: boolean;
  lastFire: number;
  armedAt: number;
  readyAt: number; // terakhir kali tangan di dekat dagu
  upFrom: number;  // uppercut hanya membaca riwayat sejak waktu ini
}
interface Detected { kind: PunchKind; power: number }

const P = RULES.punch;

function clampPower(x: number): number {
  return Math.min(1, Math.max(P.minPower, x));
}

function newHand(): HandState {
  return { history: [], armed: true, lastFire: -Infinity, armedAt: -Infinity, readyAt: NaN, upFrom: -Infinity };
}

// c dibaca ulang setiap frame, jadi pemanggil boleh memperbaruinya (lihat feed.ts).
export function createPunchDetector(c: Calibration): PunchDetector {
  const hands: Record<Side, HandState> = {
    left: newHand(),
    right: newHand(),
  };

  let lastPunch: PunchEvent | null = null;

  function detectStraight(h: HandState, ext: number, angle: number, t: number): Detected | null {
    if (ext < P.straightExt || angle < P.straightMinAngle) return null;
    let low: Sample | null = null;
    for (const s of h.history) {
      if (s.t >= t || t - s.t > P.straightWindowMs) continue;
      if (!low || s.ext < low.ext) low = s;
    }
    if (!low || low.ext > P.straightStartExt || ext - low.ext < P.straightMinGain) return null;
    const speed = (ext - low.ext) / ((t - low.t) / 1000);
    return { kind: 'straight', power: clampPower(speed / P.straightRefSpeed) };
  }

  // Jab ke arah lensa. Kamera tidak bisa mengukur lengan yang menjulur ke arahnya, tetapi siku terlihat
  // naik ke dekat bahu sementara kepalan tetap di sisi badannya sendiri.
  function detectFront(h: HandState, now: Sample): Detected | null {
    if (now.ey < P.frontMinElbowY || now.sy < P.frontMinWristY || now.sx < P.frontMinWristX) return null;
    if (now.ext < P.frontMinExt) return null;
    const past = h.history.filter((s) => s.t < now.t && now.t - s.t <= P.straightWindowMs);
    let low: Sample | null = null;
    for (const s of past) if (!low || s.ey < low.ey) low = s;
    if (!low || now.ey - low.ey < P.frontMinElbowRise || low.sy < P.frontStartMinWristY) return null;
    if (past.some((s) => Math.abs(now.sx - s.sx) > P.frontMaxSideMove)) return null;
    // Hook melewati posisi ini dengan cepat; jab berhenti sebentar di sini.
    // Di bawah 15 fps tidak ada frame sedekat itu, jadi frame terakhir yang dipakai.
    const near = past.filter((s) => now.t - s.t <= P.frontSettleMs);
    const recent = near.length > 0 ? near : past.slice(-1);
    if (recent.some((s) => Math.abs(now.sx - s.sx) > P.frontSettleMove)) return null;
    const speed = (now.ey - low.ey) / ((now.t - low.t) / 1000);
    return { kind: 'straight', power: clampPower(speed / P.frontRefSpeed) };
  }

  function detectCurve(
    side: Side, h: HandState, now: Sample, angle: number, t: number,
  ): Detected | null {
    if (angle < P.curveMinAngle || angle > P.curveMaxAngle) return null;
    const up = farthest(h, now, t, Math.max(h.armedAt, h.upFrom));
    const canUppercut = t - h.readyAt <= P.readyForMs;
    if (canUppercut && up && up.dy > P.uppercutRatio * Math.abs(up.dx)) return { kind: 'uppercut', power: up.power };

    const any = farthest(h, now, t, h.armedAt);
    if (!any || any.dy > P.uppercutRatio * Math.abs(any.dx) || -any.dy > Math.abs(any.dx)) return null;
    const towardCenter = side === 'right' ? any.dx < 0 : any.dx > 0;
    return towardCenter ? { kind: 'hook', power: any.power } : null;
  }

  // Perpindahan terjauh pergelangan terhadap bahu, atau null kalau kurang dari batas.
  function farthest(h: HandState, now: Sample, t: number, from: number): { dx: number; dy: number; power: number } | null {
    let best: Sample | null = null;
    let bestD = 0;
    for (const s of h.history) {
      if (s.t >= t || s.t < from || t - s.t > P.curveWindowMs) continue;
      const d = Math.hypot(now.x - s.x, now.y - s.y);
      if (d > bestD) { best = s; bestD = d; }
    }
    if (!best || bestD < P.curveMinTravel) return null;

    return {
      dx: now.x - best.x,
      dy: now.y - best.y,
      power: clampPower(bestD / ((t - best.t) / 1000) / P.curveRefSpeed),
    };
  }

  function step(side: Side, f: PoseFrame): PunchEvent | null {
    const h = hands[side];
    const a = ARM[side];
    const wrist = f.j[a.wrist];
    if (Number.isNaN(h.readyAt)) h.readyAt = f.t;
    // Tangan kabur atau tertutup: posisinya tebakan, jadi frame ini tidak dipakai untuk tangan itu.
    if (wrist.v < P.minVisibility || f.j[a.elbow].v < P.minVisibility) return null;

    // Diukur terhadap bahu supaya maju atau merunduk tidak terbaca sebagai gerakan tangan.
    // Saat pemain mendekat bahunya melebar di gambar, jadi pakai ukuran yang lebih besar.
    const midX = (f.j.lShoulder.ix + f.j.rShoulder.ix) / 2;
    const midY = (f.j.lShoulder.iy + f.j.rShoulder.iy) / 2;
    const scale = Math.max(c.shoulderImg, dist2(f.j.lShoulder, f.j.rShoulder));
    const ext = dist3(wrist, f.j[a.shoulder]) / c.armLength;
    const shoulder = f.j[a.shoulder];
    const out = side === 'right' ? 1 : -1;
    const now: Sample = {
      t: f.t,
      ext,
      x: (wrist.ix - midX) / scale,
      y: -(wrist.iy - midY) / scale,
      sx: (out * (wrist.ix - shoulder.ix)) / scale,
      sy: -(wrist.iy - shoulder.iy) / scale,
      ey: -(f.j[a.elbow].iy - shoulder.iy) / scale,
    };

    h.history.push(now);
    h.history = h.history.filter((s) => f.t - s.t <= P.historyMs);

    const hit = fire(side, h, f, now);
    const near = now.y >= P.readyMinY && dist2(wrist, f.j.nose) / scale <= P.readyMaxNoseDist;
    if (near && !hit) {
      // Baru kembali ke dagu: gerakan naik yang membawanya ke sini bukan uppercut.
      if (!(f.t - h.readyAt <= P.readyForMs)) h.upFrom = f.t;
      h.readyAt = f.t;
    }
    if (!hit) return null;
    h.readyAt = -Infinity;
    return {
      hand: side,
      kind: hit.kind,
      t: f.t,
      power: hit.power,
      aimX: (wrist.ix - midX) / c.shoulderImg,
      aimY: -(wrist.iy - midY) / c.shoulderImg,
    };
  }

  function fire(side: Side, h: HandState, f: PoseFrame, now: Sample): Detected | null {
    const ext = now.ext;

    if (!h.armed) {
      if (f.t - h.lastFire >= P.rearmMs && (ext <= P.rearmExt || now.ey <= P.rearmElbowY)) {
        h.armed = true;
        h.armedAt = f.t;
      }
      else return null;
    }

    const angle = elbowAngle(f, side);
    const a = ARM[side];
    // Lengan lurus yang menggantung ke bawah atau mengarah ke belakang badan bukan pukulan.
    const drop = f.j[a.shoulder].wy - f.j[a.wrist].wy;
    const hanging = drop > P.straightMaxDrop * dist3(f.j[a.wrist], f.j[a.shoulder]);
    const behind = f.j[a.wrist].wz - f.j[a.shoulder].wz < -P.straightMaxBehind;
    const hit = (hanging || behind ? null : detectStraight(h, ext, angle, f.t)) ?? detectFront(h, now) ?? detectCurve(side, h, now, angle, f.t);
    if (!hit) return null;

    h.armed = false;
    h.lastFire = f.t;
    h.history = [];
    return hit;
  }

  return {
    update(f) {
      // Badan yang memutar ikut menggerakkan tangan satunya, jadi dua tangan yang terbaca hampir
      // bersamaan dihitung satu: yang lebih dulu, atau yang lebih kuat kalau di frame yang sama.
      const before = lastPunch;
      const found = (['left', 'right'] as const)
        .map((side) => step(side, f))
        .filter((e): e is PunchEvent => e !== null && (before?.hand === e.hand || e.t - (before?.t ?? -Infinity) >= P.otherHandMs));
      const best = found.reduce<PunchEvent | null>((a, b) => (a && a.power >= b.power ? a : b), null);
      if (!best) return [];
      lastPunch = best;
      return [best];
    },
  };
}
