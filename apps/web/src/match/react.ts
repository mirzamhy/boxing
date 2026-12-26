import * as THREE from 'three';
import { RULES, type PunchKind, type Side } from '@jotos/shared';
import type { BodyPose, FootPose } from '../avatar/boxer';
import { FOOT_AHEAD, type Move } from './bot-pose';

// Reaksi badan bot saat terkena: terdorong mundur, melangkah, dan jatuh saat KO.
// Hanya tampilan. Jarak, jangkauan, dan nyawa tetap dihitung dari posisi bot di aturan ring.
// Sumbu: +Z = ke pemain, +X = kiri bot, meter dan detik.

const D = RULES.damage.base;
// Pukulan terkeras yang mungkin: uppercut penuh yang mendarat duluan.
const HARDEST = Math.max(D.straight, D.hook, D.uppercut) * RULES.ring.counter;
// Keras = paling sedikit sekuat straight bertenaga penuh.
export const HARD_DAMAGE = D.straight;
export const PUSH_MAX = RULES.ring.maxStepM;

export interface Hit {
  damage: number;
  hand: Side; // tangan pemain
  kind: PunchKind;
}

// 0 sampai 1, dibanding pukulan terkeras.
export const forceOf = (damage: number) => Math.min(1, Math.max(0, damage / HARDEST));
// Seberapa jauh bot terdorong (meter). Pukulan ringan hanya menyentak kepala.
export const pushOf = (damage: number) => (damage >= HARD_DAMAGE ? PUSH_MAX * forceOf(damage) : 0);

// Pegas tanpa ayunan balik: terdorong cepat, lalu kembali sendiri. Puncaknya 1/rate detik setelah pukulan.
class Spring {
  x = 0;
  v = 0;
  constructor(readonly rate: number) {}
  // Tambahan kecepatan supaya puncaknya sejauh peak dari keadaan diam.
  kick(peak: number): void {
    this.v += peak * this.rate * Math.E;
  }
  step(dt: number): void {
    const k = this.v + this.rate * this.x;
    const e = Math.exp(-this.rate * dt);
    this.x = (this.x + k * dt) * e;
    this.v = k * e - this.rate * this.x;
  }
}

const PUSH_RATE = 6;
const SNAP_RATE = 11;
const HEAD_BACK = THREE.MathUtils.degToRad(34);
const HEAD_TURN = THREE.MathUtils.degToRad(30);
const CHEST_BACK = THREE.MathUtils.degToRad(14);

// Badan yang membungkuk digeser mundur supaya kepalanya tetap di posisi bot di ring,
// dan ada ruang untuk maju saat memukul.
const KNEE_OUT = 0.2; // lutut sedikit membuka supaya kedua paha tidak bergesek
const BODY_BACK = 0.15;
const CHIN_DOWN = THREE.MathUtils.degToRad(8);

const STEP_S = 0.2; // satu langkah
const STEP_AT = 0.07; // kaki melangkah kalau badan sudah sejauh ini darinya
const STEP_LIFT = 0.05;

interface Foot {
  x: number;
  z: number;
  lift: number;
  from: { x: number; z: number };
  to: { x: number; z: number };
  t: number; // 1 = menapak
}

// Kaki menapak di lantai dan melangkah menyusul badan, bergantian.
export class Feet {
  left: Foot;
  right: Foot;
  constructor(x: number, z: number) {
    const foot = (): Foot => ({ x, z, lift: 0, from: { x, z }, to: { x, z }, t: 1 });
    this.left = foot();
    this.right = foot();
  }
  step(x: number, z: number, vx: number, vz: number, dt: number): void {
    const feet = [this.left, this.right];
    for (const f of feet) {
      if (f.t >= 1) continue;
      f.t = Math.min(1, f.t + dt / STEP_S);
      const k = THREE.MathUtils.smoothstep(f.t, 0, 1);
      f.x = f.from.x + (f.to.x - f.from.x) * k;
      f.z = f.from.z + (f.to.z - f.from.z) * k;
      f.lift = STEP_LIFT * Math.sin(Math.PI * f.t);
    }
    if (feet.some((f) => f.t < 0.6)) return;
    const away = (f: Foot) => Math.hypot(x - f.x, z - f.z);
    const next = feet.filter((f) => f.t >= 1).sort((a, b) => away(b) - away(a))[0];
    if (!next || away(next) < STEP_AT) return;
    next.from = { x: next.x, z: next.z };
    next.to = { x: x + vx * STEP_S * 0.5, z: z + vz * STEP_S * 0.5 };
    next.t = 0;
  }
}

// Jatuh: lutut lemas, terduduk, punggung lalu kepala sampai ke lantai, kaki terjulur.
// Tiap baris: detik, nilai, dan cara menuju nilai itu ('in' = makin cepat seperti jatuh, 'out' = melambat).
type Ease = 'in' | 'out' | 'soft';
type Track = readonly (readonly [number, number, Ease])[];
export const FALL = {
  hipsY: [[0, 0.949, 'soft'], [0.62, 0.101, 'in'], [1.0, 0.089, 'soft']],
  hipsBack: [[0, 0, 'soft'], [0.62, 0.46, 'soft'], [1.0, 0.52, 'out']], // di belakang tumit
  hipsLean: [[0, 0, 'soft'], [0.62, 30, 'soft'], [0.98, 88, 'in']], // derajat ke belakang
  chestLean: [[0, 0, 'soft'], [0.62, 18, 'soft'], [1.0, 90, 'in']],
  headLean: [[0, 0, 'soft'], [0.12, 30, 'out'], [0.62, 6, 'soft'], [1.0, 62, 'in'], [1.1, 106, 'in']],
  feetOut: [[0, 0, 'soft'], [0.75, 0, 'soft'], [1.55, 0.29, 'soft']], // tumit bergeser ke depan
  toesUp: [[0, 0, 'soft'], [0.8, 0, 'soft'], [1.4, 28, 'soft']],
  toesOut: [[0, 0, 'soft'], [0.5, 0, 'soft'], [1.55, 28, 'soft']],
  kneesOut: [[0, 0, 'soft'], [0.55, 0.2, 'soft'], [1.55, 0.3, 'soft']],
  limp: [[0, 0, 'soft'], [0.45, 1, 'soft']],
} satisfies Record<string, Track>;
export const FALL_S = 1.6;
// Arah lengan kiri dalam dunia; x dibalik untuk kanan.
export const FALL_ARMS: [number, [number, number, number], [number, number, number]][] = [
  [0, [0.45, -0.85, 0.3], [0.25, -0.5, 0.8]],
  [0.45, [0.5, -0.8, 0.35], [0.35, -0.5, 0.8]],
  [0.7, [0.75, -0.45, 0.45], [0.55, -0.1, 0.85]],
  [1.02, [0.93, -0.33, 0.2], [0.9, 0.21, 0.4]],
];

export function track(keys: Track, t: number): number {
  let [t0, v0] = keys[0]!;
  for (const [t1, v1, ease] of keys) {
    if (t < t1) {
      const u = Math.max(0, (t - t0) / (t1 - t0));
      const k = ease === 'in' ? u * u : ease === 'out' ? u * (2 - u) : u * u * (3 - 2 * u);
      return v0 + (v1 - v0) * k;
    }
    [t0, v0] = [t1, v1];
  }
  return v0;
}

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const turn = (axis: THREE.Vector3, angle: number) => new THREE.Quaternion().setFromAxisAngle(axis, angle);
const back = (deg: number) => turn(X, -THREE.MathUtils.degToRad(deg));
const HIPS_Y = track(FALL.hipsY, 0);

function armsAt(t: number): { upper: THREE.Vector3; fore: THREE.Vector3 } {
  let a = FALL_ARMS[0]!;
  for (const b of FALL_ARMS) {
    if (t < b[0]) {
      const k = THREE.MathUtils.smoothstep(t, a[0], b[0]);
      const mix = (i: 1 | 2) => new THREE.Vector3(...a[i]).normalize().lerp(new THREE.Vector3(...b[i]).normalize(), k);
      return { upper: mix(1), fore: mix(2) };
    }
    a = b;
  }
  return { upper: new THREE.Vector3(...a[1]), fore: new THREE.Vector3(...a[2]) };
}

export interface Reaction {
  hit(h: Hit): void;
  fall(): void;
  // Geser badan dari tempat bot di ring, untuk mengarahkan sarung pemain.
  shift(): { x: number; z: number };
  // 0 = berdiri, 1 = sudah telentang.
  down(): number;
  // z: tempat bot di ring. move: gerakan tinjunya. sway: goyang ke samping (meter).
  update(t: number, z: number, move: Move, sway: number): BodyPose;
}

export function createReaction(): Reaction {
  const pushZ = new Spring(PUSH_RATE);
  const pushX = new Spring(PUSH_RATE);
  const pitch = new Spring(SNAP_RATE);
  const yaw = new Spring(SNAP_RATE);
  const chest = new Spring(PUSH_RATE);
  let feet: Feet | null = null;
  let last = 0;
  let fallAt: number | null = null;
  let falling = false;
  let start = { x: 0, z: 0 };
  let ringZ = 0;
  let sinceFall = 0;

  return {
    hit({ damage, hand, kind }) {
      if (falling) return;
      const f = forceOf(damage);
      const push = pushOf(damage);
      // Pukulan beruntun tidak menumpuk melebihi satu langkah.
      pushZ.kick(-Math.max(0, Math.min(push, PUSH_MAX + pushZ.x)));
      // Hook pemain mendorong kepala dan badan ke arah pukulannya. Kiri pemain = -X.
      const side = kind === 'hook' ? (hand === 'left' ? 1 : -1) : 0;
      pushX.kick(side * push * 0.3);
      yaw.kick(side * HEAD_TURN * Math.max(0.3, f));
      pitch.kick(HEAD_BACK * Math.max(0.25, f) * (side ? 0.4 : 1));
      chest.kick(CHEST_BACK * f);
    },
    fall() {
      falling = true;
    },
    shift: () => ({ x: pushX.x, z: pushZ.x }),
    down: () => (falling ? THREE.MathUtils.smoothstep(sinceFall, 0.1, 1.1) : 0),
    update(t, z, move, sway) {
      const st = move.stance;
      const rad = THREE.MathUtils.degToRad;
      // stand: 1 = kuda-kuda penuh, 0 = sejajar (saat jatuh).
      const yawed = (deg: number, lean: number, stand: number) =>
        turn(Y, rad(deg) * stand).multiply(turn(X, rad(lean) * stand));
      const stanceFoot = (side: Side, stand: number) => {
        const deg = (side === 'left' ? st.leftFoot : st.rightFoot) * stand;
        const heel = (side === 'left' ? st.leftHeel : st.rightHeel) * stand;
        const knee = THREE.MathUtils.clamp((deg + st.hips * stand) / 2, -60, 60);
        return {
          ahead: (side === 'left' ? 1 : -1) * FOOT_AHEAD * stand,
          ball: turn(Y, rad(deg)).multiply(turn(X, rad(heel))),
          kneeOut: (side === 'left' ? 1 : -1) * Math.tan(rad(knee)) + KNEE_OUT * stand,
        };
      };
      const tilt = (stand: number) => turn(new THREE.Vector3(0, 0, 1), -rad(st.side) * stand).multiply(turn(X, rad(st.lean) * stand));
      const dt = last ? Math.min(0.05, Math.max(0, (t - last) / 1000)) : 0;
      last = t;
      feet ??= new Feet(pushX.x + sway, z + pushZ.x);
      if (falling && fallAt === null) {
        fallAt = 0;
        ringZ = z;
        start = { x: pushX.x + sway, z: pushZ.x };
      }
      for (const s of [pitch, yaw, chest]) s.step(dt);
      if (fallAt === null) {
        pushZ.step(dt);
        pushX.step(dt);
        const x = pushX.x + sway;
        const at = z + pushZ.x;
        feet.step(x, at, pushX.v, pushZ.v, dt);
        const foot = (f: Foot, side: Side): FootPose => {
          const s = stanceFoot(side, 1);
          return {
            at: new THREE.Vector3(f.x, f.lift, f.z - z + s.ahead - BODY_BACK),
            turn: turn(X, rad(12) * (f.lift / STEP_LIFT)),
            ball: s.ball,
            kneeOut: s.kneeOut,
          };
        };
        const jolt = turn(X, -Math.min(chest.x, CHEST_BACK));
        return {
          hips: new THREE.Vector3(x, -st.drop, pushZ.x - BODY_BACK),
          hipsTurn: turn(X, rad(st.lean) * 0.4).multiply(turn(Y, rad(st.hips))),
          chestTurn: jolt.clone().multiply(tilt(1)).multiply(turn(Y, rad(st.chest))),
          headTurn: turn(Y, yaw.x).multiply(jolt).multiply(turn(X, CHIN_DOWN - Math.min(pitch.x, HEAD_BACK))),
          feet: { left: foot(feet.left, 'left'), right: foot(feet.right, 'right') },
          arms: move.arms,
          limp: null,
        };
      }
      fallAt += dt;
      sinceFall = fallAt;
      const f = fallAt;
      const heels = (feet.left.z + feet.right.z) / 2 - ringZ;
      const settle = THREE.MathUtils.smoothstep(f, 0, 0.62);
      const heelX = (feet.left.x + feet.right.x) / 2;
      const hipsZ = start.z + (heels - start.z) * settle - track(FALL.hipsBack, f);
      const out = track(FALL.toesOut, f);
      const stand = 1 - THREE.MathUtils.smoothstep(f, 0, 0.5);
      const foot = (p: Foot, side: 1 | -1): FootPose => {
        p.lift *= Math.exp(-dt * 20);
        // Kaki yang sedang bersilang atau terentang saat KO kembali sejajar selagi lutut menekuk.
        const even = 1 - Math.exp(-dt * 9);
        p.x += (heelX - p.x) * even;
        p.z += (ringZ + heels - p.z) * even;
        const s = stanceFoot(side === 1 ? 'left' : 'right', stand);
        return {
          ball: s.ball,
          at: new THREE.Vector3(p.x + side * 0.05 * THREE.MathUtils.smoothstep(f, 0.3, FALL_S), p.lift, p.z - ringZ + s.ahead - BODY_BACK * stand + track(FALL.feetOut, f)),
          turn: turn(Y, side * THREE.MathUtils.degToRad(out)).multiply(back(track(FALL.toesUp, f))),
          kneeOut: s.kneeOut + track(FALL.kneesOut, f),
          heel: true,
        };
      };
      return {
        hips: new THREE.Vector3(start.x + (heelX - start.x) * settle, track(FALL.hipsY, f) - HIPS_Y - st.drop * stand, hipsZ - BODY_BACK * stand),
        hipsTurn: back(track(FALL.hipsLean, f)).multiply(yawed(st.hips, st.lean * 0.4, stand)),
        chestTurn: back(track(FALL.chestLean, f)).multiply(tilt(stand)).multiply(turn(Y, rad(st.chest) * stand)),
        headTurn: turn(Y, yaw.x).multiply(back(track(FALL.headLean, f))).multiply(turn(X, CHIN_DOWN * stand)),
        feet: { left: foot(feet.left, 1), right: foot(feet.right, -1) },
        arms: move.arms,
        limp: { weight: track(FALL.limp, f), ...armsAt(f) },
      };
    },
  };
}
