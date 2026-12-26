import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { RawPose } from '../src/camera/pose-tracker';
import { YAW_MAX, createPoseReader, shoulderLine, stepToward } from '../src/avatar/steady';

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
    const narrow = read(pose(0, 0.05))![0]!.y;
    expect(narrow / normal).toBeLessThan(2);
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
