import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { RawPose } from '../src/camera/pose-tracker';
import { SHOULDER, YAW_MAX, createPoseReader, handSeen, limitArm, shoulderLine, stepToward } from '../src/avatar/steady';

const L = 11;
const R = 12;
const deg = THREE.MathUtils.degToRad;

// Pemain dengan garis bahu diputar sebesar yaw. Lebar bahu 0,37 m, di gambar 0,2.
function pose(yaw: number, squeeze = 1): RawPose {
  const at = () => ({ x: 0.5, y: 0.5, z: 0, visibility: 1 });
  const img = Array.from({ length: 33 }, at);
  const world = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 1 }));
  const c = Math.cos(yaw);
  img[L]!.x = 0.5 + 0.1 * c * squeeze;
  img[R]!.x = 0.5 - 0.1 * c * squeeze;
  img[0]!.y = 0.3;
  world[L]!.x = 0.185 * c;
  world[R]!.x = -0.185 * c;
  world[L]!.z = 0.185 * Math.sin(yaw);
  world[R]!.z = -0.185 * Math.sin(yaw);
  return { img, world, aspect: 0.75 };
}
const yawOf = (v: THREE.Vector3) => Math.atan2(-v.z, v.x);

describe('pembaca pose avatar', () => {
  it('melewati frame yang bahunya terbaca terbalik', () => {
    const read = createPoseReader();
    expect(read(pose(0))).not.toBeNull();
    expect(read(pose(deg(170)))).toBeNull();
    expect(read(pose(deg(-120)))).toBeNull();
    expect(read(pose(deg(30)))).not.toBeNull();
  });

  it('tidak memperbesar titik saat bahu tampak sangat sempit', () => {
    const read = createPoseReader();
    const normal = read(pose(0))![0]!.y;
    const narrow = read(pose(0, 0.55))![0]!.y;
    expect(narrow / normal).toBeLessThan(2);
  });

  it('melewati kerangka yang menyangkut di muka, tapi menerima pemain yang mundur jauh', () => {
    const read = createPoseReader();
    read(pose(0));
    expect(read(pose(0, 0.3))).toBeNull();
    let now = null;
    for (let i = 0; i < 40; i++) now = read(pose(0, 0.3));
    expect(now).not.toBeNull();
    const low = pose(0);
    low.img[0]!.y = 0.52; // hidung di bawah bahu
    expect(createPoseReader()(low)).toBeNull();
  });
});

describe('batas gerak lengan', () => {
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();
  const limited = (u: THREE.Vector3, f: THREE.Vector3) => (limitArm(u, f), [u, f] as const);

  it('membiarkan guard, jab, dan hook', () => {
    for (const [u, f] of [[v(0.2, -0.9, 0.3), v(-0.2, 0.8, 0.5)], [v(-0.2, 0.08, 1), v(-0.15, 0.05, 1)], [v(0.75, 0.05, 0.65), v(-1, 0.05, 0.3)]] as const) {
      const [a, b] = limited(u.clone(), f.clone());
      expect(a.distanceTo(u)).toBeLessThan(1e-6);
      expect(b.distanceTo(f)).toBeLessThan(0.03); // hook pas di batas putar dalam, bergeser 1 derajat
    }
  });

  it('tidak membiarkan lengan terpelintir atau jauh ke belakang badan', () => {
    const [, hang] = limited(v(1, 0, 0), v(0, -1, 0)); // siku setinggi bahu, tangan menggantung
    expect(Math.asin(-hang.y)).toBeCloseTo(deg(SHOULDER.in), 5);
    const [, up] = limited(v(1, 0, 0), v(0, 0.5, -1)); // tangan di belakang kepala
    expect(up.z).toBeGreaterThan(-1e-6);
    expect(Math.asin(-limited(v(0.3, 0, -1), v(0, 1, 0))[0].z)).toBeCloseTo(deg(SHOULDER.side), 5);
    expect(Math.asin(-limited(v(0, -0.1, -1), v(0, 0, 1))[0].z)).toBeLessThanOrEqual(deg(SHOULDER.back) + 1e-6);
  });
});

describe('tangan yang terlihat', () => {
  it('ragu saat tidak terlihat, tapi mengikuti tangan yang turun keluar gambar', () => {
    const p = pose(0);
    p.img[15]!.visibility = 0.2;
    expect(handSeen(p, 'left')).toBe(0);
    expect(handSeen(p, 'right')).toBe(1);
    p.img[15]!.y = 1.1;
    expect(handSeen(p, 'left')).toBe(1);
  });
});

describe('garis bahu', () => {
  it('membiarkan putaran biasa dan membatasi yang berlebihan', () => {
    const line = (a: number) => new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
    expect(yawOf(shoulderLine(line(deg(30))))).toBeCloseTo(deg(30), 5);
    expect(yawOf(shoulderLine(line(deg(65))))).toBeCloseTo(YAW_MAX, 5);
    expect(yawOf(shoulderLine(line(deg(-65))))).toBeCloseTo(-YAW_MAX, 5);
  });

  it('membatasi kemiringan', () => {
    const v = shoulderLine(new THREE.Vector3(0.3, 1, 0));
    expect(Math.atan2(v.y, Math.hypot(v.x, v.z))).toBeLessThanOrEqual(deg(25) + 1e-6);
  });
});

describe('geser badan', () => {
  it('tidak melompat, tapi sampai ke tujuan', () => {
    const p = new THREE.Vector3();
    const goal = new THREE.Vector3(0.7, 0, 0);
    stepToward(p, goal, 1 / 30);
    expect(p.x).toBeLessThan(0.1);
    for (let i = 0; i < 30; i++) stepToward(p, goal, 1 / 30);
    expect(p.x).toBeCloseTo(0.7, 5);
  });
});
