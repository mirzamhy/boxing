import { describe, expect, it } from 'vitest';
import { guardHands } from '../src/body';
import { calibrate } from '../src/calibration';
import { blockPunch, blocksLeft, freshGuard, guardedView, tickGuard } from '../src/guard';
import { Match, type Views } from '../src/match';
import type { PunchEvent } from '../src/punch';
import { neutral, setJ } from './helpers';

const up = { head: { x: 0, y: 0 }, guard: true };

describe('daya tahan guard (mekanik bagian 3.3)', () => {
  it('guard penuh pecah setelah 9 jab, 7 hook, atau 5 uppercut penuh', () => {
    for (const [kind, n] of [['straight', 9], ['hook', 7], ['uppercut', 5]] as const) {
      const g = freshGuard();
      expect(blocksLeft(g, kind)).toBe(n);
      for (let i = 1; i < n; i++) expect(blockPunch(g, kind, 1, i)).toBe(false);
      expect(blockPunch(g, kind, 1, n)).toBe(true);
      expect(blocksLeft(g, kind)).toBe(0);
    }
  });

  it('pulih 5 per detik setelah 1,5 detik tanpa menahan pukulan', () => {
    const g = freshGuard();
    blockPunch(g, 'uppercut', 1, 0);
    tickGuard(g, 1500, 1500);
    expect(g.value).toBe(80);
    tickGuard(g, 3500, 2000);
    expect(g.value).toBeCloseTo(90, 6);
  });

  it('pecah 3 detik, lalu kembali di 50 dan langsung bisa pulih', () => {
    const g = { ...freshGuard(), value: 5 };
    expect(blockPunch(g, 'straight', 1, 1000)).toBe(true);
    expect(guardedView(up, g)!.guard).toBe(false);
    expect(tickGuard(g, 3999, 100)).toBe(false);
    expect(tickGuard(g, 4000, 1)).toBe(true);
    expect(g.value).toBe(50);
    expect(guardedView(up, g)!.guard).toBe(true);
    tickGuard(g, 5000, 1000);
    expect(g.value).toBeCloseTo(55, 6);
  });

  it('guardHands menunjukkan tangan yang turun', () => {
    const f = setJ(neutral(), 'lWrist', { iy: 0.6 });
    expect(guardHands(f, calibrate([neutral()]))).toEqual({ left: false, right: true });
  });
});

describe('Match: guard pecah', () => {
  const views: Views = { a: { head: { x: 0, y: 0 }, guard: false }, b: up };
  const jab = (): PunchEvent => ({ hand: 'right', kind: 'straight', t: 0, power: 1, aimX: 0, aimY: 0.1 });

  it('pukulan yang memecahkan masih tertahan, pukulan berikutnya kena penuh', () => {
    const m = new Match(0);
    m.tick(999, views);
    m.players.b.guard.value = 12;
    m.players.b.guard.lastBlockAt = 999;
    m.punch('a', jab(), 1000);
    expect(m.tick(1150, views).map((e) => e.type)).toEqual(['blocked', 'guardBreak']);
    m.punch('a', jab(), 1200);
    expect(m.tick(1350, views)[0]).toMatchObject({ type: 'hit', damage: 7 });
  });
});
