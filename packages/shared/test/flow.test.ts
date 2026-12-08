import { describe, expect, it } from 'vitest';
import { calibrate } from '../src/calibration';
import { createPlayerFeed } from '../src/feed';
import { Match, type MatchEvent } from '../src/match';
import type { PoseFrame } from '../src/pose';
import { jab, neutral, setJ } from './helpers';

const c = calibrate([neutral()]);

function handsDown(t: number): PoseFrame {
  const f = neutral(t);
  setJ(f, 'lWrist', { iy: 0.6 });
  setJ(f, 'rWrist', { iy: 0.6 });
  return f;
}

function fight(defender: (t: number) => PoseFrame) {
  const a = createPlayerFeed(c);
  const b = createPlayerFeed(c);
  const m = new Match(0);
  const events: MatchEvent[] = [];
  const frames: Array<[number, PoseFrame]> = [[0, neutral(0)], [50, jab(50, 0.36)], [100, jab(100, 0.6)], [250, neutral(250)]];
  for (const [t, fa] of frames) {
    const ra = a.accept(fa);
    const rb = b.accept(defender(t));
    for (const p of ra.punches) m.punch('a', p, t);
    events.push(...m.tick(t, { a: ra.view, b: rb.view }));
  }
  return { m, events };
}

describe('aliran frame -> feed -> Match', () => {
  it('jab kanan ke lawan yang tangannya turun: kena 7', () => {
    const { m, events } = fight(handsDown);
    expect(events).toEqual([
      { type: 'hit', attacker: 'a', zone: 'head', kind: 'straight', damage: 7, counter: false, weak: false, t: 250 },
    ]);
    expect(m.players.b.hp).toBe(93);
  });

  it('jab kanan ke lawan yang guard: diblok', () => {
    const { events } = fight(neutral);
    expect(events).toHaveLength(1);
    expect(events[0]!.type).toBe('blocked');
  });
});
