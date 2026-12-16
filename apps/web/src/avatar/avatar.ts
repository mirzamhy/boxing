import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { PunchKind, Side } from '@jotos/shared';
import type { RawPose } from '../camera/pose-tracker';

// Avatar percobaan: tulang Mixamo digerakkan langsung dari titik dunia MediaPipe.
// Sumbu: avatar menghadap +Z (ke kamera), kiri avatar = +X, atas = +Y.

const MP = {
  nose: 0, lEar: 7, rEar: 8, lShoulder: 11, rShoulder: 12, lElbow: 13, rElbow: 14,
  lWrist: 15, rWrist: 16, lPinky: 17, rPinky: 18, lIndex: 19, rIndex: 20,
} as const;

// Kamera kurang membaca seberapa jauh lengan maju, jadi arah depan lengan diperbesar.
const ARM_DEPTH_GAIN = 1.6;
// Hidung selalu sedikit di bawah garis telinga; tanpa koreksi kepala tampak menunduk.
const HEAD_PITCH_FIX = THREE.MathUtils.degToRad(-18);
const SMOOTH = 0.5;
// Batas supaya tebakan yang meleset tidak membuat pose mustahil untuk tinju.
const HEAD_MAX = THREE.MathUtils.degToRad(35);
const HAND_MIN_FRONT = 0.05; // meter: kepalan selalu di depan bahu
const FIST = THREE.MathUtils.degToRad(-80);
const SHOULDER_WIDTH = 0.37; // meter, jarak dua sendi bahu model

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

export interface Avatar {
  // shift: geser badan dalam lebar bahu (x ke kanan pemain, y ke bawah).
  update(pose: RawPose | null, shift: { x: number; y: number } | null): void;
  // Pukulan yang dideteksi game: lengan itu dibantu animasi sampai lurus.
  punch(hand: Side, kind: PunchKind): void;
  // Sudut kamera dalam derajat: 0 = dari depan (seperti lawan), 60 = dari samping.
  setView(deg: number): void;
  render(): void;
  resize(w: number, h: number): void;
  dispose(): void;
}

// Titik dunia MediaPipe salah membaca tangan di depan wajah (guard tinggi terbaca di dada),
// jadi atas-bawah dan kiri-kanan diambil dari gambar, dan hanya maju-mundur dari titik dunia.
// Skala gambar ke meter memakai lebar bahu: lebar bahu di gambar = lebar bahu di dunia.
function points(pose: RawPose): THREE.Vector3[] {
  const { img, world, aspect } = pose;
  const l = MP.lShoulder;
  const r = MP.rShoulder;
  const cx = (img[l]!.x + img[r]!.x) / 2;
  const cy = ((img[l]!.y + img[r]!.y) / 2) * aspect;
  const imgWidth = Math.hypot(img[l]!.x - img[r]!.x, (img[l]!.y - img[r]!.y) * aspect);
  const worldWidth = Math.hypot(world[l]!.x - world[r]!.x, world[l]!.y - world[r]!.y, world[l]!.z - world[r]!.z);
  const k = worldWidth / Math.max(imgWidth, 1e-3);
  return img.map((p, i) => new THREE.Vector3((p.x - cx) * k, -(p.y * aspect - cy) * k, -world[i]!.z));
}

function basis(x: THREE.Vector3, up: THREE.Vector3): THREE.Quaternion {
  const X = x.clone().normalize();
  const Y = up.clone().addScaledVector(X, -up.dot(X)).normalize();
  const Z = new THREE.Vector3().crossVectors(X, Y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
}

export async function createAvatar(canvas: HTMLCanvasElement, url: string): Promise<Avatar> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0E0F12');
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  const place = (deg: number) => {
    const a = THREE.MathUtils.degToRad(deg);
    camera.position.set(Math.sin(a) * 2.3, 1.4, Math.cos(a) * 2.3);
    camera.lookAt(0, 1.25, 0);
  };
  place(0);
  scene.add(new THREE.HemisphereLight('#EDE6D6', '#2A2C33', 1.6));
  const sun = new THREE.DirectionalLight('#ffffff', 2.2);
  sun.position.set(1.5, 3, 2.5);
  scene.add(sun);

  // Lantai ring sederhana: kanvas abu dengan tiga tali di belakang.
  const floor = new THREE.Mesh(new THREE.BoxGeometry(4, 0.1, 3), new THREE.MeshStandardMaterial({ color: '#3A3D46' }));
  floor.position.set(0, -0.05, -0.4);
  scene.add(floor);
  for (const [i, y] of [0.5, 0.85, 1.2].entries()) {
    const rope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 4, 8),
      new THREE.MeshStandardMaterial({ color: i === 1 ? '#EDE6D6' : '#D7263D' }),
    );
    rope.rotation.z = Math.PI / 2;
    rope.position.set(0, y, -1.8);
    scene.add(rope);
  }

  const gltf = await new GLTFLoader().loadAsync(url);
  const root = gltf.scene;
  scene.add(root);
  root.traverse((o) => {
    if (/Backpack|Holster/i.test(o.name)) o.visible = false;
    if ((o as THREE.Mesh).isMesh) o.frustumCulled = false;
  });
  const bone = (n: string) => {
    const b = root.getObjectByName(`mixamorig${n}`);
    if (!b) throw new Error(`Tulang ${n} tidak ada di model`);
    return b;
  };
  const B = {
    spine: [bone('Spine'), bone('Spine1'), bone('Spine2')],
    neck: bone('Neck'),
    head: bone('Head'),
    lArm: bone('LeftArm'), lFore: bone('LeftForeArm'), lHand: bone('LeftHand'),
    rArm: bone('RightArm'), rFore: bone('RightForeArm'), rHand: bone('RightHand'),
  };
  const rest = new Map<THREE.Object3D, THREE.Quaternion>();
  root.traverse((o) => rest.set(o, o.quaternion.clone()));
  root.updateMatrixWorld(true);
  const restWorld = new Map<THREE.Object3D, THREE.Quaternion>();
  for (const b of [...B.spine, B.neck, B.head]) restWorld.set(b, b.getWorldQuaternion(new THREE.Quaternion()));

  // Jari mengepal tetap, karena kamera tidak membaca jari.
  root.traverse((o) => {
    if (/Hand(Index|Middle|Ring|Pinky)\d$/.test(o.name)) o.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), FIST));
  });
  const fists = new Map<THREE.Object3D, THREE.Quaternion>();
  root.traverse((o) => fists.set(o, o.quaternion.clone()));

  function setWorld(b: THREE.Object3D, q: THREE.Quaternion): void {
    const parent = b.parent!.getWorldQuaternion(new THREE.Quaternion());
    b.quaternion.copy(parent.invert().multiply(q));
    b.updateMatrixWorld(true);
  }

  // Putar tulang supaya arah dari sendinya ke anak tulangnya sama dengan dir.
  function aim(b: THREE.Object3D, child: THREE.Object3D, dir: THREE.Vector3): void {
    b.updateMatrixWorld(true);
    if (dir.lengthSq() < 1e-8) return;
    const from = child.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(new THREE.Vector3())).normalize();
    const delta = new THREE.Quaternion().setFromUnitVectors(from, dir.clone().normalize());
    setWorld(b, delta.multiply(b.getWorldQuaternion(new THREE.Quaternion())));
  }

  let smooth: THREE.Vector3[] | null = null;
  const punches: Partial<Record<Side, { kind: PunchKind; start: number }>> = {};
  const base = root.position.clone();

  return {
    update(pose, shift) {
      if (!pose || pose.img.length < 25 || pose.world.length < 25) return;
      const now = points(pose);
      // Satu angka rusak (NaN) akan terbawa terus oleh penghalusan, jadi frame seperti itu dilewati.
      if (!now.every((q) => Number.isFinite(q.x + q.y + q.z))) return;
      smooth = smooth ? smooth.map((s, i) => s.lerp(now[i]!, SMOOTH)) : now;
      const p = smooth.map((q) => q.clone());
      for (const [s, e, w] of [[MP.lShoulder, MP.lElbow, MP.lWrist], [MP.rShoulder, MP.rElbow, MP.rWrist]] as const) {
        p[e]!.z = Math.max(p[e]!.z, p[s]!.z - HAND_MIN_FRONT);
        p[w]!.z = Math.max(p[w]!.z, p[s]!.z + HAND_MIN_FRONT);
      }
      for (const [o, q] of fists) o.quaternion.copy(q);
      root.updateMatrixWorld(true);

      // Pinggul sering di luar bingkai webcam dan tebakannya meleset, jadi badan hanya diputar
      // dari garis bahu (menoleh dan miring), tidak membungkuk.
      const camTorso = basis(p[MP.lShoulder]!.clone().sub(p[MP.rShoulder]!), new THREE.Vector3(0, 1, 0));
      const now2 = performance.now();
      const weight = (s: Side) => (punches[s] ? punchWeight(now2 - punches[s]!.start) : 0);
      // Pukulan memutar badan: bahu yang memukul maju.
      const twist = (weight('right') - weight('left')) * PUNCH_TWIST;
      const torso = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), twist).multiply(camTorso);
      const id = new THREE.Quaternion();
      B.spine.forEach((b, i) => setWorld(b, id.clone().slerp(torso, (i + 1) / 3).multiply(restWorld.get(b)!)));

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
      const hand = (w: number, i: number, k: number) =>
        p[i]!.clone().add(p[k]!).multiplyScalar(0.5).sub(p[w]!);
      const blend = (side: Side, part: 'upper' | 'fore', tracked: THREE.Vector3) => {
        const w = weight(side);
        if (w <= 0) return tracked;
        const pose = PUNCH_POSE[punches[side]!.kind][part].clone();
        if (side === 'right') pose.x = -pose.x;
        pose.normalize().applyQuaternion(torso);
        return tracked.clone().normalize().lerp(pose, w);
      };
      for (const s of ['left', 'right'] as const) {
        const L = s === 'left';
        const [sh, el, wr, ix, pk] = L
          ? [MP.lShoulder, MP.lElbow, MP.lWrist, MP.lIndex, MP.lPinky]
          : [MP.rShoulder, MP.rElbow, MP.rWrist, MP.rIndex, MP.rPinky];
        const [arm, fore, hnd] = L ? [B.lArm, B.lFore, B.lHand] : [B.rArm, B.rFore, B.rHand];
        aim(arm, fore, blend(s, 'upper', seg(sh, el)));
        aim(fore, hnd, blend(s, 'fore', seg(el, wr)));
        // Saat dibantu, kepalan lurus dengan lengan bawah.
        const handDir = hand(wr, ix, pk).normalize().lerp(blend(s, 'fore', seg(el, wr)).normalize(), weight(s));
        aim(hnd, bone(L ? 'LeftHandMiddle1' : 'RightHandMiddle1'), handDir);
      }

      if (shift) {
        // Kanan pemain = -X avatar. Turun di gambar = turun di dunia.
        root.position.set(base.x - shift.x * SHOULDER_WIDTH, base.y - Math.max(0, shift.y) * SHOULDER_WIDTH, base.z);
      }
    },
    punch(hand, kind) {
      punches[hand] = { kind, start: performance.now() };
    },
    setView(deg) {
      place(deg);
    },
    render() {
      renderer.render(scene, camera);
    },
    resize(w, h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    dispose() {
      renderer.dispose();
    },
  };
}
