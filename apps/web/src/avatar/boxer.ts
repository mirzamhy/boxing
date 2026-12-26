import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RULES, type PunchKind, type Side } from '@jotos/shared';
import type { RawPose } from '../camera/pose-tracker';
import { createPoseReader, handSeen, limitArm, shoulderLine, stepToward } from './steady';

// Model petinju: tulang bernama Mixamo digerakkan langsung dari titik MediaPipe atau dari pose buatan (bot).
// Modelnya manekin pria semi realistis dari 3d-studio-lab (models/manekin/petinju/buat_petinju.py).
// Sumbu: avatar menghadap +Z (ke kamera), kiri avatar = +X, atas = +Y.

const MP = {
  nose: 0, lEar: 7, rEar: 8, lShoulder: 11, rShoulder: 12, lElbow: 13, rElbow: 14,
  lWrist: 15, rWrist: 16, lPinky: 17, rPinky: 18, lIndex: 19, rIndex: 20,
} as const;

// Warna sudut ring untuk bahan model.
export type Corner = 'merah' | 'biru';
export const CORNERS: Record<Corner, Record<string, string>> = {
  merah: { Sarung: '#C42026', Kain: '#B3202A', Kain_Gelap: '#7E1620' },
  biru: { Sarung: '#1F55C4', Kain: '#1E4FA8', Kain_Gelap: '#143672' },
};
export const BOXER_MODEL = '/models/petinju.glb';

// Kamera kurang membaca seberapa jauh lengan maju, jadi arah depan lengan diperbesar.
const ARM_DEPTH_GAIN = 1.6;
// Hidung selalu sedikit di bawah garis telinga; tanpa koreksi kepala tampak menunduk.
const HEAD_PITCH_FIX = THREE.MathUtils.degToRad(-18);
const SMOOTH = 0.5;
const LOST_KEEP = 0.7; // sisa keyakinan per frame saat badan salah baca: habis dalam sekitar setengah detik
// Batas supaya tebakan yang meleset tidak membuat pose mustahil untuk tinju.
const HEAD_MAX = THREE.MathUtils.degToRad(35);
const HAND_MIN_FRONT = 0.05; // meter: kepalan selalu di depan bahu
// Sarung menahan pergelangan, jadi kepalan hanya sedikit menekuk dari lengan bawah.
const WRIST_MAX = THREE.MathUtils.degToRad(22);
// Lengan yang hampir lurus tidak punya arah tekuk siku sendiri; sebesar ini arah tekuk bawaan ikut dihitung.
const HINGE_REST = 0.25;
// Bagian puntiran lengan yang diikuti tulang bantu, sama dengan rangka manekin (3d-studio-lab models/manekin/rig.py).
const TWIST = { ArmSwing: 0.08, ArmTwist: 0.54, UpLegHalf: 0.15, UpLegSwing: 0.38 } as const;
const ROLL = 0.5;
// Selangka ikut naik dan maju saat lengan diangkat, sama dengan rangka manekin (3d-studio-lab models/manekin/pose.py). Derajat.
const COLLAR = { from: 35, to: 180, up: 20, forward: 12, back: 8 };
const ELBOW_MIN = 38; // derajat: lengan bawah menempel lengan atas
const SETTLE = 5; // ulangan supaya kepalan lepas dari badan dan dari kepalan satunya
const ELBOW_OPEN = 172; // derajat: siku paling lurus
const GLOVE_GAP = 0.2; // meter antara pusat dua sarung supaya tidak bertabrakan
const GLOVE_AHEAD = 0.1; // meter dari pergelangan ke pusat sarung
const GLOVE_LINE = [0.02, 0.13] as const; // garis tengah sarung dari pergelangan (sarungnya -0,025 sampai 0,218 m)
// Lengan avatar tidak masuk badan: setengah lebar dan tebal dada model, lalu jari-jari lengan bawah (meter).
const CHEST = { x: 0.195, z: 0.135 };
const FOREARM_R = 0.05;
const HEAD_CLEAR = RULES.ring.headR + RULES.ring.gloveR;
const NOSE_AHEAD = 0.09; // meter dari pusat kepala ke ujung hidung
// Tangan yang tidak terlihat kamera kembali ke guard: letak sarung dari hidung, sama dengan sarung belakang bot.
const GUARD_FIST = new THREE.Vector3(0.12, -0.1, 0.14);
const GUARD_POLE = new THREE.Vector3(0.3, -1, -0.1);
const LEG_REACH = 0.9995; // kaki tidak pernah ditarik lebih panjang dari tulangnya
const HEEL_BACK = 0.068; // meter dari pergelangan ke titik tumpu tumit

// Bantuan pukulan: kamera kurang membaca lengan yang lurus ke depan, jadi setelah game mendeteksi
// pukulan, lengan avatar dibawa ke pose pukulan penuh lalu kembali mengikuti kamera.
const PUNCH_IN_MS = 90;
const PUNCH_HOLD_MS = 110;
const PUNCH_OUT_MS = 200;
const PUNCH_TWIST = THREE.MathUtils.degToRad(18);
// Arah lengan atas dan lengan bawah dalam ruang badan, untuk tangan kiri (sisi +X).
// x dikali -1 untuk tangan kanan. z = ke depan (ke lawan).
const PUNCH_POSE: Record<PunchKind, { upper: THREE.Vector3; fore: THREE.Vector3 }> = {
  straight: { upper: new THREE.Vector3(-0.2, 0.08, 1), fore: new THREE.Vector3(-0.15, 0.05, 1) },
  hook: { upper: new THREE.Vector3(0.75, 0.05, 0.65), fore: new THREE.Vector3(-1, 0.05, 0.3) },
  uppercut: { upper: new THREE.Vector3(0.1, -0.55, 0.85), fore: new THREE.Vector3(-0.15, 1, 0.45) },
};

function punchWeight(age: number): number {
  if (age < 0) return 0;
  if (age < PUNCH_IN_MS) return age / PUNCH_IN_MS;
  if (age < PUNCH_IN_MS + PUNCH_HOLD_MS) return 1;
  const out = (age - PUNCH_IN_MS - PUNCH_HOLD_MS) / PUNCH_OUT_MS;
  return out >= 1 ? 0 : 1 - out * out;
}

// Gerakan badan di luar pose pukulan (untuk bot): pinggul, condong badan, kaki, dan lengan lemas.
export interface FootPose {
  at: THREE.Vector3; // geser pergelangan kaki dari pose berdiri (meter)
  turn: THREE.Quaternion; // putaran telapak dari pose berdiri
  kneeOut: number; // lutut membuka ke samping: 0 = lurus ke depan, 1 = 45 derajat
  heel?: boolean; // telapak berputar di tumit, jadi tumit tetap di lantai
  ball?: THREE.Quaternion; // putaran di bola kaki: arah telapak dan tumit terangkat, ujung kaki tetap di lantai
}
// Satu lengan dari letak sarung; siku mencari tempatnya sendiri ke arah pole.
export interface ArmPose {
  fist(head: THREE.Vector3): THREE.Vector3; // pusat sarung di dunia, dari letak kepala bot
  pole: THREE.Vector3;
  thumb: THREE.Vector3;
  maxElbow: number; // siku paling lurus (derajat)
  // Badan maju atau mundur di atas kakinya supaya siku menjadi segini saat sampai di goal. weight 0 = diam.
  brace?: { goal: THREE.Vector3; elbow: number; weight: number; max: number };
}
export interface BodyPose {
  hips: THREE.Vector3; // geser pinggul dari pose berdiri (meter)
  hipsTurn: THREE.Quaternion;
  chestTurn: THREE.Quaternion;
  headTurn: THREE.Quaternion;
  feet: Record<Side, FootPose>;
  arms: Record<Side, ArmPose>;
  // Arah lengan kiri dalam dunia (x dibalik untuk kanan), dicampur sebesar weight.
  limp: { weight: number; upper: THREE.Vector3; fore: THREE.Vector3 } | null;
}

export interface Boxer {
  root: THREE.Object3D;
  // Tinggi hidung model saat berdiri (meter).
  noseY: number;
  // shift: geser badan dalam lebar bahu (x ke kanan pemain, y ke bawah).
  update(pose: RawPose | null, shift: { x: number; y: number } | null): void;
  // Titik ruang badan (meter, pusat di tengah bahu, +X = kiri petinju, +Y atas, +Z depan),
  // diurutkan seperti 33 titik MediaPipe.
  // seen: seberapa yakin letak tiap tangan (0 sampai 1).
  applyPoints(p: THREE.Vector3[], shift: { x: number; y: number } | null, seen?: Record<Side, number>): void;
  // Seluruh badan dari pose buatan (bot).
  applyBody(body: BodyPose): void;
  // Pukulan: lengan itu dibantu animasi sampai lurus.
  punch(hand: Side, kind: PunchKind): void;
}

// Putaran searah sumbu tulang (radian) dan sisanya: q = tekuk × puntir.
function swingTwist(q: THREE.Quaternion, axis: THREE.Vector3): { swing: THREE.Quaternion; twist: number } {
  const d = q.x * axis.x + q.y * axis.y + q.z * axis.z;
  let twist = 2 * Math.atan2(d, q.w);
  if (twist > Math.PI) twist -= 2 * Math.PI;
  if (twist < -Math.PI) twist += 2 * Math.PI;
  const swing = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(axis, -twist));
  return { swing, twist };
}

const half = (q: THREE.Quaternion) => new THREE.Quaternion().slerp(q, 0.5);

function basis(x: THREE.Vector3, up: THREE.Vector3): THREE.Quaternion {
  const X = x.clone().normalize();
  const Y = up.clone().addScaledVector(X, -up.dot(X)).normalize();
  const Z = new THREE.Vector3().crossVectors(X, Y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
}

export async function createBoxer(scene: THREE.Scene, corner: Corner): Promise<Boxer> {
  const gltf = await new GLTFLoader().loadAsync(BOXER_MODEL);
  const root = gltf.scene;
  scene.add(root);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.frustumCulled = false;
    const mat = m.material as THREE.MeshStandardMaterial;
    const color = CORNERS[corner][mat.name];
    if (color) mat.color.set(color);
  });
  const bone = (n: string) => {
    const b = root.getObjectByName(`mixamorig${n}`);
    if (!b) throw new Error(`Tulang ${n} tidak ada di model`);
    return b;
  };
  const B = {
    hips: bone('Hips'),
    spine: [bone('Spine'), bone('Spine1'), bone('Spine2')],
    neck: bone('Neck'),
    head: bone('Head'),
  };
  const rest = new Map<THREE.Object3D, THREE.Quaternion>();
  root.traverse((o) => rest.set(o, o.quaternion.clone()));
  root.updateMatrixWorld(true);
  const restWorld = new Map<THREE.Object3D, THREE.Quaternion>();
  for (const b of [B.hips, ...B.spine, B.neck, B.head]) restWorld.set(b, b.getWorldQuaternion(new THREE.Quaternion()));

  // Sumbu Y tiap tulang lengan searah tulangnya. X lengan = poros siku (menekuk ke depan), X tangan = sisi ibu jari.
  const arms = (['left', 'right'] as const).map((side) => {
    const S = side === 'left' ? 'Left' : 'Right';
    const main = { arm: bone(`${S}Arm`), fore: bone(`${S}ForeArm`), hand: bone(`${S}Hand`) };
    const bind = (b: THREE.Object3D) => b.getWorldQuaternion(new THREE.Quaternion());
    const axis = (b: THREE.Object3D, v: THREE.Vector3) => v.clone().applyQuaternion(bind(b));
    const Y = new THREE.Vector3(0, 1, 0);
    const helper = (name: string) => {
      const b = bone(S + name);
      return { b, bind: bind(b), parent: bind(b.parent!).invert() };
    };
    return {
      side,
      ...main,
      bindArm: bind(main.arm), bindFore: bind(main.fore), bindHand: bind(main.hand),
      collar: main.arm.parent!, bindShoulder: bind(main.arm.parent!),
      armAxis: axis(main.arm, Y), foreAxis: axis(main.fore, Y), hinge: axis(main.arm, new THREE.Vector3(1, 0, 0)),
      upper: main.arm.getWorldPosition(new THREE.Vector3()).distanceTo(main.fore.getWorldPosition(new THREE.Vector3())),
      fist: main.fore.getWorldPosition(new THREE.Vector3()).distanceTo(main.hand.getWorldPosition(new THREE.Vector3())) + GLOVE_AHEAD,
      armSwing: helper('ArmSwing'), armTwist: helper('ArmTwist'), elbow: helper('Elbow'),
      foreTwist: helper('ForeArmTwist'), wrist: helper('Wrist'),
    };
  });
  type Arm = (typeof arms)[number];

  const legs = (['left', 'right'] as const).map((side) => {
    const S = side === 'left' ? 'Left' : 'Right';
    const main = { thigh: bone(`${S}UpLeg`), shin: bone(`${S}Leg`), foot: bone(`${S}Foot`), toe: bone(`${S}ToeBase`) };
    const bind = (b: THREE.Object3D) => b.getWorldQuaternion(new THREE.Quaternion());
    const at = (b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3());
    const [hip, knee, ankle, toe] = [at(main.thigh), at(main.shin), at(main.foot), at(main.toe)];
    const helper = (name: string) => {
      const b = bone(S + name);
      return { b, bind: bind(b), parent: bind(b.parent!).invert() };
    };
    const thighAxis = knee.clone().sub(hip).normalize();
    const shinAxis = ankle.clone().sub(knee).normalize();
    return {
      side,
      ...main,
      bindThigh: bind(main.thigh), bindShin: bind(main.shin), bindFoot: bind(main.foot), bindToe: bind(main.toe),
      thighAxis, shinAxis, ankle,
      thighLength: hip.distanceTo(knee), shinLength: knee.distanceTo(ankle),
      // Tumit di lantai, tepat di bawah dan sedikit di belakang pergelangan.
      heel: new THREE.Vector3(0, -ankle.y, -HEEL_BACK),
      ball: new THREE.Vector3(toe.x - ankle.x, -ankle.y, toe.z - ankle.z),
      half: helper('UpLegHalf'), swing: helper('UpLegSwing'), kneeHalf: helper('Knee'),
    };
  });
  type Leg = (typeof legs)[number];

  function setWorld(b: THREE.Object3D, q: THREE.Quaternion): void {
    const parent = b.parent!.getWorldQuaternion(new THREE.Quaternion());
    b.quaternion.copy(parent.invert().multiply(q));
    b.updateMatrixWorld(true);
  }

  // Putaran tulang anak terhadap induknya sejak pose diam, dalam sumbu dunia pose diam.
  function turned(child: THREE.Object3D, bindChild: THREE.Quaternion, parent: THREE.Object3D, bindParent: THREE.Quaternion): THREE.Quaternion {
    const now = (b: THREE.Object3D, bind: THREE.Quaternion) => b.getWorldQuaternion(new THREE.Quaternion()).multiply(bind.clone().invert());
    return now(parent, bindParent).invert().multiply(now(child, bindChild));
  }

  // Selangka mengikuti arah lengan atas (u, dunia), jadi bahu tetap bulat dan ketiak tidak melar saat lengan terangkat.
  function poseCollar(a: Arm, torso: THREE.Quaternion, u: THREE.Vector3): void {
    const d = u.clone().normalize().applyQuaternion(torso.clone().invert());
    const s = a.side === 'left' ? 1 : -1;
    const lift = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(-d.y, -1, 1)));
    const up = COLLAR.up * THREE.MathUtils.smoothstep(lift, COLLAR.from, COLLAR.to);
    const ahead = COLLAR.forward * THREE.MathUtils.smoothstep(d.z, 0, 1) - COLLAR.back * THREE.MathUtils.smoothstep(-d.z, 0, 1);
    const turn = (x: number, y: number, z: number, deg: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x, y, z), THREE.MathUtils.degToRad(deg));
    setWorld(a.collar, torso.clone().multiply(turn(0, 1, 0, -s * ahead)).multiply(turn(0, 0, 1, s * up)).multiply(a.bindShoulder));
  }

  // Arah tangan yang boleh terhadap lengan bawah.
  function bentHand(f: THREE.Vector3, h: THREE.Vector3): THREE.Vector3 {
    const bend = h.angleTo(f);
    if (bend <= WRIST_MAX) return h;
    return f.clone().lerp(h, Math.sin(WRIST_MAX) / (Math.sin(WRIST_MAX) + Math.sin(bend - WRIST_MAX))).normalize();
  }

  // Satu lengan dari arah lengan atas (u), lengan bawah (f), kepalan (h), dan sisi ibu jari.
  function poseArm(a: Arm, torso: THREE.Quaternion, u: THREE.Vector3, f: THREE.Vector3, h: THREE.Vector3, thumb: THREE.Vector3): void {
    if (Math.min(u.lengthSq(), f.lengthSq(), h.lengthSq()) < 1e-8) return;
    u.normalize();
    f.normalize();
    h.normalize();
    const from = a.armAxis.clone().applyQuaternion(torso);
    const rest = a.hinge.clone().applyQuaternion(torso).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(from, u));
    const hinge = new THREE.Vector3().crossVectors(u, f).addScaledVector(rest, HINGE_REST);
    h = bentHand(f, h);
    const along = (x: THREE.Vector3, y: THREE.Vector3) => basis(x.clone().addScaledVector(y, -x.dot(y)), y);
    setWorld(a.arm, along(hinge, u));
    setWorld(a.fore, along(hinge, f));
    setWorld(a.hand, along(thumb, h));

    // Tulang bantu membagi tekukan dan puntiran supaya kulit di bahu, siku, dan pergelangan tidak terjepit.
    const put = (k: Arm['elbow'], q: THREE.Quaternion) => k.b.quaternion.copy(k.parent).multiply(q).multiply(k.bind);
    const spin = (axis: THREE.Vector3, angle: number) => new THREE.Quaternion().setFromAxisAngle(axis, angle);
    const s = swingTwist(turned(a.arm, a.bindArm, a.arm.parent!, a.bindShoulder), a.armAxis);
    put(a.armSwing, s.swing.clone().multiply(spin(a.armAxis, TWIST.ArmSwing * s.twist)));
    put(a.armTwist, s.swing.clone().multiply(spin(a.armAxis, TWIST.ArmTwist * s.twist)));
    put(a.elbow, half(turned(a.fore, a.bindFore, a.arm, a.bindArm)));
    const w = swingTwist(turned(a.hand, a.bindHand, a.fore, a.bindFore).invert(), a.foreAxis);
    put(a.foreTwist, spin(a.foreAxis, -ROLL * w.twist));
    put(a.wrist, spin(a.foreAxis, -0.5 * (1 + ROLL) * w.twist).multiply(half(w.swing.clone().invert())));
  }

  // Panjang bahu ke sarung untuk sudut siku tertentu.
  const span = (a: Arm, deg: number) => Math.sqrt(a.upper ** 2 + a.fist ** 2 - 2 * a.upper * a.fist * Math.cos(THREE.MathUtils.degToRad(deg)));

  // Arah lengan atas dan bawah supaya sarung sampai di fist; selangka langsung ikut.
  function reachFor(a: Arm, arm: Pick<ArmPose, 'pole' | 'maxElbow'>, fist: THREE.Vector3, torso: THREE.Quaternion) {
    const shoulder = a.arm.getWorldPosition(new THREE.Vector3());
    const line = fist.clone().sub(shoulder);
    const d = THREE.MathUtils.clamp(line.length(), span(a, ELBOW_MIN), span(a, arm.maxElbow));
    line.normalize();
    const pole = arm.pole.clone().addScaledVector(line, -arm.pole.dot(line)).normalize();
    const along = (d * d + a.upper ** 2 - a.fist ** 2) / (2 * d);
    const bend = Math.sqrt(Math.max(0, a.upper ** 2 - along * along));
    const upper = line.clone().multiplyScalar(along).addScaledVector(pole, bend).divideScalar(a.upper);
    const fore = line.clone().multiplyScalar(d).addScaledVector(upper, -a.upper).normalize();
    poseCollar(a, torso, upper);
    return { shoulder, upper, fore };
  }

  const read = createPoseReader();
  let movedAt = 0;
  // Putaran yang membawa tulang dari pose berdiri (arah a, poros lutut = X dunia) ke arah b dengan poros h.
  function aim(a: THREE.Vector3, b: THREE.Vector3, h: THREE.Vector3): THREE.Quaternion {
    const frame = (y: THREE.Vector3, x: THREE.Vector3) => basis(x.clone().addScaledVector(y, -x.dot(y)), y);
    return frame(b, h).multiply(frame(a, new THREE.Vector3(1, 0, 0)).invert());
  }

  const ankleOf = (l: Leg, f: FootPose): THREE.Vector3 => {
    const p = l.ankle.clone().add(f.at);
    if (f.heel) p.add(l.heel).sub(l.heel.clone().applyQuaternion(f.turn));
    if (f.ball) p.add(l.ball).sub(l.ball.clone().applyQuaternion(f.ball));
    return p.add(root.position);
  };

  // Satu kaki dari letak telapak: lutut mencari tempatnya sendiri dari panjang paha dan betis.
  function poseLeg(l: Leg, f: FootPose): void {
    const hip = l.thigh.getWorldPosition(new THREE.Vector3());
    const line = ankleOf(l, f).sub(hip);
    const reach = THREE.MathUtils.clamp(line.length(), 0.2, (l.thighLength + l.shinLength) * LEG_REACH);
    line.normalize();
    const out = (l.side === 'left' ? 1 : -1) * f.kneeOut;
    const pole = new THREE.Vector3(out, 0.35 * Math.abs(line.z), 1);
    pole.addScaledVector(line, -pole.dot(line)).normalize();
    const along = (reach * reach + l.thighLength ** 2 - l.shinLength ** 2) / (2 * reach);
    const side = Math.sqrt(Math.max(0, l.thighLength ** 2 - along * along));
    const thigh = line.clone().multiplyScalar(along).addScaledVector(pole, side).normalize();
    const shin = line.clone().multiplyScalar(reach).addScaledVector(thigh, -l.thighLength).normalize();
    const hinge = new THREE.Vector3().crossVectors(pole, line);
    setWorld(l.thigh, aim(l.thighAxis, thigh, hinge).multiply(l.bindThigh));
    setWorld(l.shin, aim(l.shinAxis, shin, hinge).multiply(l.bindShin));
    const sole = f.ball ? f.turn.clone().multiply(f.ball) : f.turn.clone();
    setWorld(l.foot, sole.clone().multiply(l.bindFoot));
    if (f.ball) {
      // Jari kaki tetap rata di lantai walau tumit terangkat.
      const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(f.ball);
      const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(ahead.x, ahead.z));
      setWorld(l.toe, f.turn.clone().multiply(flat).multiply(l.bindToe));
    }

    // Tulang bantu pangkal paha dan lutut, sama dengan rangka manekin.
    const put = (k: Leg['half'], q: THREE.Quaternion) => k.b.quaternion.copy(k.parent).multiply(q).multiply(k.bind);
    const spin = (angle: number) => new THREE.Quaternion().setFromAxisAngle(l.thighAxis, angle);
    const s = swingTwist(turned(l.thigh, l.bindThigh, B.hips, restWorld.get(B.hips)!), l.thighAxis);
    put(l.half, half(s.swing).multiply(spin(TWIST.UpLegHalf * s.twist)));
    put(l.swing, s.swing.clone().multiply(spin(TWIST.UpLegSwing * s.twist)));
    put(l.kneeHalf, half(turned(l.shin, l.bindShin, l.thigh, l.bindThigh)));
  }

  // Pinggul turun secukupnya supaya kedua telapak tetap sampai ke lantai.
  function lowerHips(body: BodyPose): void {
    let drop = 0;
    for (const l of legs) {
      const d = ankleOf(l, body.feet[l.side]).sub(l.thigh.getWorldPosition(new THREE.Vector3()));
      const max = (l.thighLength + l.shinLength) * LEG_REACH;
      const flat = Math.hypot(d.x, d.z);
      if (flat < max) drop = Math.max(drop, -d.y - Math.sqrt(max * max - flat * flat));
    }
    B.hips.position.y -= drop;
    B.hips.updateMatrixWorld(true);
  }

  let smooth: THREE.Vector3[] | null = null;
  let last: THREE.Vector3[] | null = null; // titik terakhir yang terbaca benar
  const sure: Record<Side, number> = { left: 1, right: 1 };
  const punches: Partial<Record<Side, { kind: PunchKind; start: number }>> = {};
  const base = root.position.clone();
  const hipsRest = B.hips.position.clone();

  root.updateMatrixWorld(true);
  const place = (name: string) => root.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
  const nose = root.getObjectByName('Hidung')!;
  const noseY = place('Hidung').y;
  const shoulderWidth = place('mixamorigLeftArm').distanceTo(place('mixamorigRightArm'));

  const boxer: Boxer = {
    root,
    noseY,
    update(pose, shift) {
      const whole = pose !== null && pose.img.length >= 25 && pose.world.length >= 25;
      const now = whole ? read(pose) : null;
      if (!now) {
        // Salah baca sekejap: tahan pose terakhir. Kalau berlanjut, kedua tangan pelan-pelan kembali ke guard.
        if (last) boxer.applyPoints(last, shift, { left: sure.left * LOST_KEEP, right: sure.right * LOST_KEEP });
        return;
      }
      last = now;
      boxer.applyPoints(now, shift, { left: handSeen(pose!, 'left'), right: handSeen(pose!, 'right') });
    },
    applyPoints(now, shift, seen = { left: 1, right: 1 }) {
      // Satu angka rusak (NaN) akan terbawa terus oleh penghalusan, jadi frame seperti itu dilewati.
      if (!now.every((q) => Number.isFinite(q.x + q.y + q.z))) return;
      smooth = smooth ? smooth.map((s, i) => s.lerp(now[i]!, SMOOTH)) : now;
      const p = smooth.map((q) => q.clone());
      for (const [s, e, w] of [[MP.lShoulder, MP.lElbow, MP.lWrist], [MP.rShoulder, MP.rElbow, MP.rWrist]] as const) {
        p[e]!.z = Math.max(p[e]!.z, p[s]!.z - HAND_MIN_FRONT);
        p[w]!.z = Math.max(p[w]!.z, p[s]!.z + HAND_MIN_FRONT);
      }
      for (const [o, q] of rest) o.quaternion.copy(q);
      root.updateMatrixWorld(true);

      // Pinggul sering di luar bingkai webcam dan tebakannya meleset, jadi badan hanya diputar
      // dari garis bahu (menoleh dan miring), tidak membungkuk.
      const camTorso = basis(shoulderLine(p[MP.lShoulder]!.clone().sub(p[MP.rShoulder]!)), new THREE.Vector3(0, 1, 0));
      const now2 = performance.now();
      const weight = (s: Side) => (punches[s] ? punchWeight(now2 - punches[s]!.start) : 0);
      // Pukulan memutar badan: bahu yang memukul maju.
      const twist = (weight('right') - weight('left')) * PUNCH_TWIST;
      const torso = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), twist).multiply(camTorso);
      B.spine.forEach((b, i) => setWorld(b, new THREE.Quaternion().slerp(torso, (i + 1) / 3).multiply(restWorld.get(b)!)));

      const earMid = p[MP.lEar]!.clone().add(p[MP.rEar]!).multiplyScalar(0.5);
      const face = p[MP.nose]!.clone().sub(earMid);
      const ears = p[MP.lEar]!.clone().sub(p[MP.rEar]!);
      const up = new THREE.Vector3().crossVectors(face, ears.clone().normalize());
      let head = basis(ears, up).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), HEAD_PITCH_FIX));
      const turn = torso.angleTo(head);
      if (turn > HEAD_MAX) head = torso.clone().slerp(head, HEAD_MAX / turn);
      setWorld(B.neck, torso.clone().slerp(head, 0.4).multiply(restWorld.get(B.neck)!));
      setWorld(B.head, head.clone().multiply(restWorld.get(B.head)!));

      const seg = (a: number, b: number) => {
        const d = p[b]!.clone().sub(p[a]!);
        d.z *= ARM_DEPTH_GAIN;
        return d;
      };
      const hand = (w: number, i: number, k: number) => p[i]!.clone().add(p[k]!).multiplyScalar(0.5).sub(p[w]!);
      const blend = (side: Side, part: 'upper' | 'fore', tracked: THREE.Vector3) => {
        const w = weight(side);
        if (w <= 0) return tracked;
        const pose = PUNCH_POSE[punches[side]!.kind][part].clone();
        if (side === 'right') pose.x = -pose.x;
        pose.normalize().applyQuaternion(torso);
        return tracked.clone().normalize().lerp(pose, w);
      };
      const inverse = torso.clone().invert();
      const noseAt = nose.getWorldPosition(new THREE.Vector3());
      const skull = noseAt.clone().sub(new THREE.Vector3(0, 0, NOSE_AHEAD).applyQuaternion(head));
      const plans = arms.map((a) => {
        const s = a.side;
        const L = s === 'left';
        const [sh, el, wr, ix, pk] = L
          ? [MP.lShoulder, MP.lElbow, MP.lWrist, MP.lIndex, MP.lPinky]
          : [MP.rShoulder, MP.rElbow, MP.rWrist, MP.rIndex, MP.rPinky];
        // Saat dibantu, kepalan lurus dengan lengan bawah.
        const handDir = hand(wr, ix, pk).normalize().lerp(blend(s, 'fore', seg(el, wr)).normalize(), weight(s));
        // Ibu jari ke arah tengah badan dan wajah: telapak ke dalam saat guard, ke bawah saat jab dan hook.
        // Uppercut: telapak ke badan sendiri, jadi ibu jari ke luar.
        const inward = L ? -1 : 1;
        const thumb = new THREE.Vector3(inward, 0, -1);
        if (punches[s]?.kind === 'uppercut') thumb.lerp(new THREE.Vector3(-inward, 0, 0), weight(s));
        thumb.applyQuaternion(torso);

        // Tangan yang hilang dari kamera kembali ke guard, bukan ke tebakan kamera.
        const out = (v: THREE.Vector3) => new THREE.Vector3(L ? v.x : -v.x, v.y, v.z).applyQuaternion(torso);
        const guard = reachFor(a, { pole: out(GUARD_POLE), maxElbow: ELBOW_OPEN }, noseAt.clone().add(out(GUARD_FIST)), torso);
        sure[s] += (seen[s] - sure[s]) * SMOOTH;
        const upper = blend(s, 'upper', guard.upper.lerp(seg(sh, el).normalize(), sure[s]));
        const fore = blend(s, 'fore', guard.fore.lerp(seg(el, wr).normalize(), sure[s]));
        for (const v of [upper, fore]) v.applyQuaternion(inverse).setX(L ? v.x : -v.x);
        limitArm(upper, fore);
        for (const v of [upper, fore]) v.setX(L ? v.x : -v.x).applyQuaternion(torso);
        handDir.lerp(fore, 1 - sure[s]);

        poseCollar(a, torso, upper);
        const fist = a.arm.getWorldPosition(new THREE.Vector3()).addScaledVector(upper, a.upper).addScaledVector(fore, a.fist);
        return { a, upper, fore, handDir, thumb, fist };
      });

      // Kepalan keluar dari dada dan kepala, lalu kedua sarung saling memberi tempat. Tiap geseran mengubah
      // arah lengan bawah, jadi diulang beberapa kali.
      const mid = plans[0]!.a.collar.getWorldPosition(new THREE.Vector3()).add(plans[1]!.a.collar.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
      const across = new THREE.Vector3(1, 0, 0).applyQuaternion(torso);
      // Tangan yang sedang memukul tidak digeser oleh tangan satunya.
      const [wl, wr] = [1 - weight('left'), 1 - weight('right')];
      const [near, far] = [new THREE.Vector3(), new THREE.Vector3()];
      const gloves = plans.map(() => new THREE.Line3());
      const fores = plans.map(() => new THREE.Line3());
      const clearOfChest = (at: THREE.Vector3, r: number): THREE.Vector3 => {
        const [w, d] = [CHEST.x + r, CHEST.z + r];
        at.sub(mid).applyQuaternion(inverse);
        if (at.y < 0 && Math.hypot(at.x / w, at.z / d) < 1) {
          at.z = Math.max(at.z, 0.02);
          const k = 1 / Math.max(0.05, Math.hypot(at.x / w, at.z / d));
          if (k > 1) at.set(at.x * k, at.y, at.z * k);
        }
        return at.applyQuaternion(torso).add(mid);
      };
      const clearOfBody = (at: THREE.Vector3): THREE.Vector3 => {
        clearOfChest(at, RULES.ring.gloveR);
        const away = at.clone().sub(skull);
        return away.length() < HEAD_CLEAR ? at.copy(skull).addScaledVector(away.normalize(), HEAD_CLEAR) : at;
      };
      for (let i = 0; i < SETTLE; i++) {
        plans.forEach((p, k) => {
          const h = bentHand(p.fore.normalize(), p.handDir.normalize());
          const wrist = p.fist.clone().addScaledVector(p.fore, -GLOVE_AHEAD);
          const line = gloves[k]!.set(wrist.clone().addScaledVector(h, GLOVE_LINE[0]), wrist.addScaledVector(h, GLOVE_LINE[1]));
          for (const end of [line.start, line.end]) {
            const move = clearOfBody(end.clone()).sub(end);
            for (const v of [p.fist, line.start, line.end]) v.add(move);
          }
          const from = p.fist.clone().addScaledVector(p.fore, -GLOVE_AHEAD);
          fores[k]!.set(from.clone().addScaledVector(p.fore, GLOVE_AHEAD - p.a.fist), from);
        });
        gloves[0]!.distanceSqToLine3(gloves[1]!, near, far);
        const between = near.sub(far);
        const x = between.dot(across);
        const rest = GLOVE_GAP ** 2 - between.addScaledVector(across, -x).lengthSq();
        const apart = rest > 0 ? Math.sqrt(rest) - x : 0;
        // Di luar pukulan, lengan kiri dan kanan tidak menyilang.
        const order = (GLOVE_GAP / 2) * Math.min(wl, wr) - plans[0]!.fist.clone().sub(plans[1]!.fist).dot(across);
        const share = Math.max(wl + wr, 1e-3);
        const push = Math.max(0, apart, order) / share;
        plans[0]!.fist.addScaledVector(across, push * wl);
        plans[1]!.fist.addScaledVector(across, -push * wr);
        // Sarung yang menyentuh lengan bawah lawannya menjauh lewat jalan terpendek.
        for (const [l, r] of [[gloves[0]!, fores[1]!], [fores[0]!, gloves[1]!]] as const) {
          l.distanceSqToLine3(r, near, far);
          const away = near.sub(far);
          const short = RULES.ring.gloveR + FOREARM_R - away.length();
          if (short <= 0) continue;
          away.normalize();
          plans[0]!.fist.addScaledVector(away, (short * wl) / share);
          plans[1]!.fist.addScaledVector(away, (-short * wr) / share);
        }
        for (const p of plans) {
          // Siku yang masuk badan diputar keluar tanpa memindahkan kepalan.
          const shoulder = p.a.arm.getWorldPosition(new THREE.Vector3());
          const elbow = clearOfChest(shoulder.clone().addScaledVector(p.upper.normalize(), p.a.upper), FOREARM_R).sub(shoulder);
          const arm = { pole: elbow.normalize().add(new THREE.Vector3(0, -0.1, 0)), maxElbow: ELBOW_OPEN };
          const goal = reachFor(p.a, arm, p.fist, torso);
          // Pergelangan ikut lengan bawah yang baru.
          p.handDir.normalize().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(p.fore.normalize(), goal.fore));
          p.upper.copy(goal.upper);
          p.fore.copy(goal.fore);
          p.fist.copy(p.a.arm.getWorldPosition(new THREE.Vector3())).addScaledVector(p.upper, p.a.upper).addScaledVector(p.fore, p.a.fist);
        }
      }
      for (const p of plans) poseArm(p.a, torso, p.upper, p.fore, p.handDir, p.thumb);

      if (shift) {
        // Kanan pemain = -X avatar. Turun di gambar = turun di dunia.
        const goal = new THREE.Vector3(base.x - shift.x * shoulderWidth, base.y - Math.max(0, shift.y) * shoulderWidth, base.z);
        stepToward(root.position, goal, Math.min(0.05, (now2 - movedAt) / 1000));
        movedAt = now2;
      }
    },
    applyBody(body) {
      for (const [o, q] of rest) o.quaternion.copy(q);
      B.hips.position.copy(hipsRest).add(body.hips);
      root.updateMatrixWorld(true);
      setWorld(B.hips, body.hipsTurn.clone().multiply(restWorld.get(B.hips)!));
      B.spine.forEach((b, i) => setWorld(b, body.hipsTurn.clone().slerp(body.chestTurn, (i + 1) / 3).multiply(restWorld.get(b)!)));
      setWorld(B.neck, body.chestTurn.clone().slerp(body.headTurn, 0.5).multiply(restWorld.get(B.neck)!));
      setWorld(B.head, body.headTurn.clone().multiply(restWorld.get(B.head)!));

      const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
      for (const a of arms) {
        const brace = body.arms[a.side].brace;
        if (!brace || brace.weight <= 0) continue;
        reachFor(a, body.arms[a.side], brace.goal, body.chestTurn);
        reachFor(a, body.arms[a.side], brace.goal, body.chestTurn);
        const line = brace.goal.clone().sub(at(a.arm));
        const flat = Math.sqrt(Math.max(0, span(a, brace.elbow) ** 2 - line.x ** 2 - line.y ** 2));
        B.hips.position.z += THREE.MathUtils.clamp(line.z - flat, -brace.max, brace.max) * brace.weight;
        B.hips.updateMatrixWorld(true);
      }
      lowerHips(body);
      for (const l of legs) poseLeg(l, body.feet[l.side]);

      const head = at(nose);
      // Lengan yang memukul dihitung dulu, lalu tangan satunya menyingkir ke luar kalau terlalu dekat.
      let busy: THREE.Line3 | null = null;
      for (const a of [...arms].sort((x, y) => +!body.arms[x.side].brace - +!body.arms[y.side].brace)) {
        const arm = body.arms[a.side];
        const fist = arm.fist(head);
        if (busy) {
          const away = fist.clone().sub(busy.closestPointToPoint(fist, true, new THREE.Vector3()));
          const o = a.side === 'left' ? 1 : -1;
          const side = GLOVE_GAP ** 2 - away.y ** 2 - away.z ** 2;
          if (side > 0) fist.x += o * Math.max(0, Math.sqrt(side) - away.x * o);
        }
        // Selangka menggeser bahu, jadi siku dicari lagi dari letak bahu yang baru.
        reachFor(a, arm, fist, body.chestTurn);
        const { shoulder, upper, fore } = reachFor(a, arm, fist, body.chestTurn);
        if (arm.brace) {
          const elbow = shoulder.clone().addScaledVector(upper, a.upper);
          busy = new THREE.Line3(elbow, elbow.clone().addScaledVector(fore, a.fist));
        }
        const thumb = arm.thumb.clone();
        if (body.limp) {
          const { weight: w, ...dir } = body.limp;
          const loose = (v: THREE.Vector3) => new THREE.Vector3(a.side === 'left' ? v.x : -v.x, v.y, v.z).normalize();
          upper.lerp(loose(dir.upper), w);
          fore.lerp(loose(dir.fore), w);
          thumb.normalize().lerp(new THREE.Vector3(a.side === 'left' ? -1 : 1, 0, -1).applyQuaternion(body.chestTurn), w);
        }
        if (body.limp) poseCollar(a, body.chestTurn, upper);
        poseArm(a, body.chestTurn, upper, fore, fore.clone(), thumb);
      }
    },
    punch(hand, kind) {
      punches[hand] = { kind, start: performance.now() };
    },
  };
  return boxer;
}
