import * as THREE from 'three';
import { RULES, type BotView, type PunchKind, type PunchPath, type Side, type V3 } from '@jotos/shared';
import type { ArmPose } from '../avatar/boxer';

// Gerakan tinju bot: kuda-kuda orthodox (kiri di depan) dan enam pukulan. Acuannya di docs/avatar.md.
// Sumbu dunia: +Z = ke pemain, +X = kiri bot. Putaran badan minus = bahu kiri maju.
const B = RULES.bot;
const LAND = B.tellMs + B.travelMs;
const BACK = LAND + B.holdMs;
export const PUNCH_MS = BACK + B.backMs;
// Jarak pusat sarung ke pusat kepala saat menempel.
const TOUCH = RULES.ring.headR + RULES.ring.gloveR;

const ARM_LATE = 40; // ms: lengan menyusul setelah pinggul dan badan mulai berputar
const SWAY_MAX = 0.119; // badan bergeser maju atau mundur paling jauh segini

// Semua sudut dalam derajat, jarak dalam meter.
export interface Stance {
  hips: number;
  chest: number;
  lean: number; // membungkuk ke depan
  side: number; // miring ke kiri bot
  drop: number;
  leftFoot: number; // arah telapak
  rightFoot: number;
  leftHeel: number; // tumit terangkat
  rightHeel: number;
}
export const STANCE: Stance = {
  hips: -40, chest: -35, lean: 9, side: 0, drop: 0.03, leftFoot: -30, rightFoot: -45, leftHeel: 0, rightHeel: 10,
};
// Tiap kaki digeser dari berdiri sejajar, jadi jarak kedua telapak sedikit lebih lebar dari bahu.
export const FOOT_AHEAD = 0.16;

type Shape = { load: Partial<Stance>; hit: Partial<Stance>; fist: [number, number, number]; via?: [number, number, number]; elbow: number };
// load = akhir ancang-ancang, hit = saat kena.
// fist = kepalan di akhir ancang-ancang dari kepala; via = belokan jalurnya dari titik kena. x plus = ke sisi tangan itu.
export const SHAPES: Record<PunchKind, Record<Side, Shape>> = {
  straight: {
    left: {
      load: { hips: -36, chest: -28 },
      hit: { hips: -45, chest: -52, rightHeel: 16 },
      fist: [0.09, -0.12, 0.2], elbow: 172,
    },
    right: {
      load: { hips: -44, chest: -46, drop: 0.05 },
      hit: { hips: 12, chest: 38, lean: 6, drop: 0.02, leftFoot: -15, rightFoot: -8, rightHeel: 14 },
      fist: [0.11, -0.13, 0.12], elbow: 172,
    },
  },
  hook: {
    left: {
      load: { hips: -28, chest: -12, drop: 0.055, side: 4 },
      hit: { hips: -58, chest: -42, drop: 0.035, leftFoot: -68, leftHeel: 18, rightHeel: 5 },
      fist: [0.24, -0.13, 0.14], via: [0.32, -0.02, -0.12], elbow: 100,
    },
    right: {
      load: { hips: -46, chest: -52, drop: 0.055, side: -4 },
      hit: { hips: 14, chest: 28, lean: 6, drop: 0.02, leftFoot: -15, rightFoot: -5, rightHeel: 14 },
      fist: [0.24, -0.13, 0.1], via: [0.32, -0.02, -0.12], elbow: 100,
    },
  },
  uppercut: {
    left: {
      load: { hips: -30, chest: -16, lean: 14, side: 9, drop: 0.075 },
      hit: { hips: -58, chest: -60, lean: 5, side: 2, drop: 0.02, leftFoot: -55, leftHeel: 14, rightHeel: 5 },
      fist: [0.13, -0.36, 0.2], via: [0.02, -0.3, -0.06], elbow: 90,
    },
    right: {
      load: { hips: -44, chest: -44, lean: 14, side: -9, drop: 0.075 },
      hit: { hips: 14, chest: 14, side: -2, drop: 0.02, leftFoot: -15, rightFoot: -8, rightHeel: 16 },
      fist: [0.13, -0.36, 0.14], via: [0.02, -0.3, -0.06], elbow: 90,
    },
  },
};

// Guard: sarung depan di depan dagu, sarung belakang di samping dagu, siku turun menempel rusuk.
const GUARD: Record<Side, [number, number, number]> = { left: [0.08, -0.1, 0.25], right: [0.12, -0.1, 0.14] };
// Tangan depan ditarik ke dagu saat tangan belakang memukul.
const COVER = new THREE.Vector3(0.16, -0.1, 0.12);
const DOWN = new THREE.Vector3(0.3, -1, -0.1);
const ELBOW: Record<PunchKind, THREE.Vector3> = {
  straight: new THREE.Vector3(0.45, -1, 0),
  hook: new THREE.Vector3(1, -0.5, 0), // siku setinggi bahu saat kena, bukan di atasnya
  uppercut: new THREE.Vector3(0.15, -1, -0.2),
};

const smooth = (t: number, a: number, b: number) => THREE.MathUtils.smoothstep(t, a, b);
const out = (side: Side) => (side === 'left' ? 1 : -1);
const vec = (v: readonly [number, number, number], side: Side) => new THREE.Vector3(v[0] * out(side), v[1], v[2]);

// Milidetik sejak awal ancang-ancang, atau null saat berjaga.
export function punchMs(view: BotView): number | null {
  const at = { tell: 0, throw: B.tellMs, hold: LAND, back: BACK };
  const long = { tell: B.tellMs, throw: B.travelMs, hold: B.holdMs, back: B.backMs };
  return view.phase === 'idle' || !view.kind || !view.hand ? null : at[view.phase] + long[view.phase] * view.phaseT;
}

// Letak pusat sarung saat sampai: menempel di muka, samping, atau bawah dagu pemain.
export function contact(kind: PunchKind, hand: Side, path: PunchPath, head: V3): THREE.Vector3 {
  const from = kind === 'hook' ? new THREE.Vector3(out(hand), -0.55, -1) : kind === 'uppercut' ? new THREE.Vector3(0, -1, -1) : new THREE.Vector3(0, -0.4, -1);
  const at = new THREE.Vector3(head.x, head.y, head.z);
  // Kalau kepala di luar jangkauan, sarung berhenti di ujung jangkauannya.
  const end = new THREE.Vector3(path.end.x, path.end.y, path.end.z);
  if (end.distanceTo(at) >= TOUCH) return end;
  return at.addScaledVector(from.normalize(), TOUCH);
}

export interface Move {
  stance: Stance;
  arms: Record<Side, ArmPose>;
}

interface Limb {
  fist: THREE.Vector3; // dari kepala
  pole: THREE.Vector3;
  thumb: THREE.Vector3;
  brace?: NonNullable<ArmPose['brace']>;
}
const limb = (): Limb => ({ fist: new THREE.Vector3(), pole: new THREE.Vector3(), thumb: new THREE.Vector3() });
// Pose terakhir, untuk menyambung pukulan yang terpotong.
interface Snap {
  ms: number | null;
  stance: Stance;
  arms: Record<Side, Limb>;
}

export interface BotMoves {
  // Sasaran dikunci saat pukulan dilepas.
  aim(target: THREE.Vector3): void;
  pose(view: BotView, t: number): Move;
}

export function createBotMoves(noseY: number): BotMoves {
  let target: THREE.Vector3 | null = null;
  let last: Snap | null = null;
  let cut: { from: Snap; at: number } | null = null;

  return {
    aim: (v) => (target = v.clone()),
    pose(view, t) {
      const ms = punchMs(view);
      if (ms === null) target = null;
      // Pukulan terpotong: badan kembali berjaga dari pose terakhir, tidak melompat.
      if (ms === null && last?.ms != null && last.ms < BACK + B.backMs * 0.7) cut = { from: last, at: t };
      if (ms !== null) cut = null;
      const kept = cut ? 1 - smooth(t, cut.at, cut.at + B.backMs) : 0;

      const kind = view.kind!;
      const hand = view.hand!;
      const shape = ms === null ? null : SHAPES[kind][hand];
      // Urutan tenaga: pinggul, lalu badan, lalu lengan.
      const back = ms === null ? 1 : smooth(ms, BACK, PUNCH_MS);
      const load = ms === null ? 0 : smooth(ms, 0, B.tellMs * 0.75);
      const drive = (from: number, to: number) => (ms === null ? 0 : smooth(ms, from, to));
      const legs = drive(B.tellMs - 60, LAND - 40);
      const trunk = drive(B.tellMs - 30, LAND);

      const stance = { ...STANCE };
      for (const k of Object.keys(stance) as (keyof Stance)[]) {
        if (shape) {
          const a = STANCE[k] + ((shape.load[k] ?? STANCE[k]) - STANCE[k]) * load;
          const w = k === 'chest' || k === 'lean' || k === 'side' ? trunk : legs;
          const b = a + ((shape.hit[k] ?? STANCE[k]) - a) * w;
          stance[k] = b + (STANCE[k] - b) * back;
        }
        if (cut) stance[k] += (cut.from.stance[k] - stance[k]) * kept;
      }
      const bob = Math.sin(t / 380) * 0.008;
      const now: Snap = { ms, stance, arms: { left: limb(), right: limb() } };

      const goal = target ?? new THREE.Vector3(0, noseY, RULES.bot.prefGapM - TOUCH + view.z);

      const arm = (side: Side): ArmPose => {
        const own = shape !== null && side === hand;
        // Tangan yang memukul pulang lebih dulu, baru tangan depan kembali ke tempatnya.
        const home = ms === null ? 1 : own ? smooth(ms, BACK, PUNCH_MS - 50) : smooth(ms, PUNCH_MS - 90, PUNCH_MS);
        const cover = shape !== null && !own && side === 'left' ? load * (1 - home) : 0;
        const w = own ? drive(B.tellMs + ARM_LATE, LAND) * (1 - home) : 0;
        const ready = own ? load * (1 - home) : 0;
        const pole = DOWN.clone().normalize().lerp(ELBOW[own ? kind : 'straight'].clone().normalize(), Math.max(w, own && kind === 'hook' ? ready * 0.75 : 0));
        pole.x *= out(side);
        // Guard: ibu jari ke wajah. Lurus dan hook: telapak ke bawah. Uppercut: telapak ke badan sendiri.
        const thumb = new THREE.Vector3(-out(side), 0, -1);
        if (own) thumb.lerp(kind === 'uppercut' ? new THREE.Vector3(out(side), 0, 0) : kind === 'hook' ? new THREE.Vector3(0, 0.35, -1) : new THREE.Vector3(-out(side), 0, 0), Math.max(w, kind === 'uppercut' ? ready : 0));
        if (cut) {
          pole.lerp(cut.from.arms[side].pole, kept);
          thumb.lerp(cut.from.arms[side].thumb, kept);
        }
        const keep: Limb = { fist: new THREE.Vector3(), pole: pole.clone(), thumb: thumb.clone() };
        // Dorongan badan ikut memudar kalau pukulannya terpotong.
        const old = cut?.from.arms[side].brace;
        if (own) keep.brace = { goal, elbow: shape.elbow, weight: trunk * (1 - back), max: SWAY_MAX };
        else if (old && kept > 0) keep.brace = { ...old, weight: old.weight * kept };
        now.arms[side] = keep;
        return {
          pole,
          thumb,
          maxElbow: own ? shape.elbow : 172,
          ...(keep.brace && { brace: keep.brace }),
          fist(head) {
            const guard = vec(GUARD[side], side).lerp(COVER, cover);
            guard.y += bob;
            const p = guard.clone();
            if (own) {
              p.lerp(vec(shape.fist, side), load);
              const end = goal.clone().sub(head);
              const via = shape.via ? end.clone().add(vec(shape.via, side)) : p.clone().add(end).multiplyScalar(0.5);
              // Makin cepat sampai kena, lalu pulang lurus ke guard.
              const u = ms! < LAND ? THREE.MathUtils.clamp((ms! - B.tellMs - ARM_LATE) / (B.travelMs - ARM_LATE), 0, 1) ** 1.5 : 1;
              p.multiplyScalar((1 - u) ** 2).addScaledVector(via, 2 * u * (1 - u)).addScaledVector(end, u * u);
              p.lerp(guard, home);
            }
            if (cut) p.lerp(cut.from.arms[side].fist, kept);
            keep.fist.copy(p);
            return p.add(head);
          },
        };
      };
      const arms = { left: arm('left'), right: arm('right') };
      last = now;
      return { stance, arms };
    },
  };
}
