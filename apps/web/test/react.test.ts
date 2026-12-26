import { RULES } from '@jotos/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { STANCE, type Move } from '../src/match/bot-pose';
import { FALL_S, Feet, HARD_DAMAGE, PUSH_MAX, createReaction, pushOf, type Hit } from '../src/match/react';

const DT = 1000 / 60;
const arm = { fist: (head: THREE.Vector3) => head.clone(), pole: new THREE.Vector3(0, -1, 0), thumb: new THREE.Vector3(0, 0, -1), maxElbow: 170 };
const still: Move = { stance: STANCE, arms: { left: arm, right: arm } };
const jab = (damage: number): Hit => ({ damage, hand: 'left', kind: 'straight' });

function play(r: ReturnType<typeof createReaction>, seconds: number, from = 1000, each?: (z: number) => void): number {
  let t = from;
  for (; t < from + seconds * 1000; t += DT) {
    r.update(t, 0, still, 0);
    each?.(r.shift().z);
  }
  return t;
}

describe('dorongan bot', () => {
  it('hanya untuk pukulan keras, makin keras makin jauh, paling jauh satu langkah', () => {
    expect(pushOf(HARD_DAMAGE - 0.1)).toBe(0);
    expect(pushOf(HARD_DAMAGE)).toBeGreaterThan(0.1);
    expect(pushOf(11)).toBeGreaterThan(pushOf(HARD_DAMAGE));
    expect(pushOf(1000)).toBe(RULES.ring.maxStepM);
  });

  it('mundur lalu kembali ke tempat', () => {
    const r = createReaction();
    const t = play(r, 0.1);
    r.hit(jab(11));
    let far = 0;
    play(r, 1.5, t, (z) => (far = Math.min(far, z)));
    expect(-far).toBeCloseTo(pushOf(11), 1);
    expect(Math.abs(r.shift().z)).toBeLessThan(0.005);
  });

  it('pukulan beruntun tidak menumpuk melebihi satu langkah', () => {
    const r = createReaction();
    let t = play(r, 0.1);
    let far = 0;
    for (let i = 0; i < 8; i++) {
      r.hit(jab(16.5));
      t = play(r, 0.12, t, (z) => (far = Math.min(far, z)));
    }
    expect(-far).toBeLessThanOrEqual(PUSH_MAX * 1.05);
  });
});

describe('langkah kaki', () => {
  it('menyusul badan, dan selalu ada satu kaki yang menapak hampir setiap saat', () => {
    const f = new Feet(0, 0);
    let bothUp = 0;
    for (let i = 0; i < 60; i++) {
      f.step(0, -0.3, 0, 0, 1 / 60);
      if (f.left.lift > 0.03 && f.right.lift > 0.03) bothUp++;
    }
    expect(f.left.z).toBeCloseTo(-0.3, 5);
    expect(f.right.z).toBeCloseTo(-0.3, 5);
    expect(bothUp).toBe(0);
  });
});

describe('jatuh', () => {
  it('berakhir telentang di lantai dan tidak bangun lagi', () => {
    const r = createReaction();
    const t = play(r, 0.1);
    r.hit(jab(11));
    r.fall();
    const end = play(r, FALL_S + 0.2, t);
    const pose = r.update(end, 0, still, 0);
    const chestUp = new THREE.Vector3(0, 0, 1).applyQuaternion(pose.chestTurn);
    expect(chestUp.y).toBeGreaterThan(0.99);
    expect(pose.hips.y).toBeLessThan(-0.8);
    expect(r.down()).toBe(1);
    r.hit(jab(16.5));
    const later = r.update(end + 500, 0, still, 0);
    expect(later.hips.distanceTo(pose.hips)).toBeLessThan(0.01);
  });
});
