import { RULES, type BotView, type PunchKind, type Side } from '@jotos/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PUNCH_MS, SHAPES, STANCE, contact, createBotMoves } from '../src/match/bot-pose';
import { playerGlove } from '../src/match/player-glove';

const B = RULES.bot;
const LAND = B.tellMs + B.travelMs;
const TOUCH = RULES.ring.headR + RULES.ring.gloveR;
const NOSE = 1.54;
const kinds: PunchKind[] = ['straight', 'hook', 'uppercut'];
const sides: Side[] = ['left', 'right'];
const all = kinds.flatMap((kind) => sides.map((hand) => [kind, hand] as const));
const idle = { phase: 'idle', phaseT: 0, hand: null, kind: null, z: 0 } as unknown as BotView;

function view(kind: PunchKind, hand: Side, ms: number): BotView {
  const steps = [['tell', B.tellMs], ['throw', B.travelMs], ['hold', B.holdMs], ['back', B.backMs]] as const;
  let left = ms;
  for (const [phase, long] of steps) {
    if (left < long) return { ...idle, phase, phaseT: left / long, hand, kind } as BotView;
    left -= long;
  }
  return idle;
}
const head = () => new THREE.Vector3(0, NOSE, 0.1);

describe('pukulan bot', () => {
  it.each(all)('%s %s: sarung sampai di titik kena lalu pulang ke guard', (kind, hand) => {
    const moves = createBotMoves(NOSE);
    const guard = moves.pose(idle, 0).arms[hand].fist(head());
    const goal = new THREE.Vector3(0, NOSE, 0.8);
    moves.pose(view(kind, hand, 0), 0);
    moves.aim(goal);
    expect(moves.pose(view(kind, hand, LAND), LAND).arms[hand].fist(head()).distanceTo(goal)).toBeLessThan(0.001);
    const end = moves.pose(view(kind, hand, PUNCH_MS - 1), PUNCH_MS - 1);
    expect(end.arms[hand].fist(head()).distanceTo(guard)).toBeLessThan(0.02);
    expect(end.stance.hips).toBeCloseTo(STANCE.hips, 0);
  });

  it('pinggul berputar lebih dulu, baru lengan', () => {
    const moves = createBotMoves(NOSE);
    moves.pose(view('straight', 'right', 0), 0);
    moves.aim(new THREE.Vector3(0, NOSE, 0.8));
    const at = B.tellMs + 40;
    const early = moves.pose(view('straight', 'right', at), at);
    const { load, hit } = SHAPES.straight.right;
    const hips = (early.stance.hips - load.hips!) / (hit.hips! - load.hips!);
    expect(hips).toBeGreaterThan(0.2);
    expect(early.arms.right.fist(head()).z).toBeLessThan(0.3);
  });

  it('pukulan yang terpotong tidak melompat', () => {
    const moves = createBotMoves(NOSE);
    moves.pose(view('straight', 'right', 0), 0);
    moves.aim(new THREE.Vector3(0, NOSE, 0.8));
    const before = moves.pose(view('straight', 'right', 460), 460);
    const a = before.arms.right.fist(head());
    const after = moves.pose(idle, 461);
    expect(after.arms.right.fist(head()).distanceTo(a)).toBeLessThan(0.02);
    expect(Math.abs(after.stance.hips - before.stance.hips)).toBeLessThan(2);
    expect(after.arms.right.brace!.weight).toBeCloseTo(before.arms.right.brace!.weight, 1);
    expect(moves.pose(idle, 461 + B.backMs).arms.right.brace).toBeUndefined();
  });

  it('sarung berhenti di kulit kepala, tidak masuk', () => {
    const me = { x: 0.05, y: NOSE, z: 0.8 };
    for (const [kind, hand] of all) {
      const path = { start: { x: 0, y: 1.4, z: 0 }, end: me } as never;
      expect(contact(kind, hand, path, me).distanceTo(new THREE.Vector3(me.x, me.y, me.z))).toBeCloseTo(TOUCH, 5);
    }
  });
});

describe('sarung pemain', () => {
  const me = { x: 0, y: NOSE, z: 0.72 };
  const bot = { x: 0, y: NOSE, z: 0 };
  const rest = (side: Side) => ({ x: side === 'left' ? -0.2 : 0.2, y: NOSE - 0.28, z: 0.32 });
  const at = (side: Side, kind: PunchKind, w: number, back = false) => playerGlove(side, rest(side), me, bot, kind, w, back).at;

  it.each(all)('%s %s berhenti di kulit kepala lawan', (kind, side) => {
    expect(at(side, kind, 1).distanceTo(new THREE.Vector3(0, NOSE, 0))).toBeCloseTo(TOUCH, 5);
  });

  it('hook melengkung lewat luar, uppercut turun dulu baru naik', () => {
    for (const side of sides) {
      expect(Math.abs(at(side, 'hook', 0.4).x)).toBeGreaterThan(Math.abs(rest(side).x));
      expect(at(side, 'uppercut', 0.35).y).toBeLessThan(rest(side).y);
      expect(at(side, 'uppercut', 1).y).toBeGreaterThan(rest(side).y);
    }
  });
});
