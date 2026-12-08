import { describe, expect, it } from 'vitest';
import { Match, type Views } from '../src/match';
import type { PunchEvent } from '../src/punch';

const center = { head: { x: 0, y: 0 }, guard: false };
const views = (b = center, a = center): Views => ({ a, b });
const jab = (o: Partial<PunchEvent> = {}): PunchEvent => ({
  hand: 'right', kind: 'straight', t: 0, power: 1, aimX: 0.5, aimY: 0.1, ...o,
});

describe('Match: pukulan', () => {
  it('kena 150 ms setelah dilempar, damage 7, stamina 94', () => {
    const m = new Match(0);
    expect(m.punch('a', jab(), 1000)).toBe(true);
    expect(m.tick(1100, views())).toEqual([]);
    const ev = m.tick(1150, views());
    expect(ev).toEqual([
      { type: 'hit', attacker: 'a', zone: 'head', kind: 'straight', damage: 7, counter: false, weak: false, t: 1150 },
    ]);
    expect(m.players.b.hp).toBe(93);
    expect(m.players.a.stamina).toBe(94);
    expect(m.players.a.score).toBe(7);
    expect(m.players.a.stats).toEqual({ thrown: 1, landed: 1, blocked: 0 });
  });

  it('meleset kalau lawan slip, lalu balasan lawan jadi counter (9,1)', () => {
    const m = new Match(0);
    m.punch('a', jab(), 1000);
    const miss = m.tick(1150, views({ head: { x: 0.7, y: 0 }, guard: false }));
    expect(miss).toEqual([{ type: 'miss', attacker: 'a', kind: 'straight', t: 1150 }]);
    m.punch('b', jab(), 1200);
    const ev = m.tick(1350, views());
    expect(ev[0]).toMatchObject({ type: 'hit', attacker: 'b', damage: 9.1, counter: true });
    expect(m.players.a.hp).toBeCloseTo(90.9, 6);
  });

  it('diblok guard: damage 1,4, stamina lawan berkurang 3', () => {
    const m = new Match(0);
    m.punch('a', jab(), 1000);
    const ev = m.tick(1150, views({ head: { x: 0, y: 0 }, guard: true }));
    expect(ev[0]).toMatchObject({ type: 'blocked', attacker: 'a', damage: 1.4 });
    expect(m.players.b.stamina).toBe(97);
    expect(m.players.b.hp).toBeCloseTo(98.6, 6);
  });

  it('lawan tidak terbaca dianggap kena', () => {
    const m = new Match(0);
    m.punch('a', jab(), 1000);
    expect(m.tick(1150, { a: center, b: null })[0]).toMatchObject({ type: 'hit' });
  });

  it('pukulan keenam dalam 1 detik ditolak', () => {
    const m = new Match(0);
    const ok = [0, 10, 20, 30, 40, 50].map((d) => m.punch('a', jab(), 1000 + d));
    expect(ok).toEqual([true, true, true, true, true, false]);
    expect(m.punch('a', jab(), 2001)).toBe(true);
  });

  it('stamina kurang: pukulan lemah, damage 2,8, stamina jadi 0', () => {
    const m = new Match(0);
    m.players.a.stamina = 3;
    m.punch('a', jab(), 1000);
    expect(m.tick(1150, views())[0]).toMatchObject({ type: 'hit', damage: 2.8, weak: true });
    expect(m.players.a.stamina).toBe(0);
  });

  it('stamina pulih 8 per detik setelah jeda 600 ms (diam 5 detik = +35,2)', () => {
    const m = new Match(0);
    m.players.a.stamina = 28;
    m.players.a.lastPunchAt = 0;
    m.tick(5000, views());
    expect(m.players.a.stamina).toBeCloseTo(63.2, 6);
  });

  it('batas laju: 5 pukulan dalam 1 detik diterima, jendela tepat 1000 ms', () => {
    const m = new Match(0);
    const ok = [1000, 1200, 1400, 1600, 1800].map((t) => m.punch('a', jab(), t));
    expect(ok).toEqual([true, true, true, true, true]);
    expect(m.punch('a', jab(), 1999)).toBe(false);
    expect(m.punch('a', jab(), 2000)).toBe(true);
  });

  it('input pukulan tidak sah ditolak tanpa biaya', () => {
    const m = new Match(0);
    const bad = [
      jab({ power: NaN }),
      jab({ power: 2 }),
      jab({ power: 0.1 }),
      jab({ aimX: Infinity }),
      jab({ aimY: NaN }),
      jab({ kind: 'kick' as never }),
    ];
    for (const p of bad) expect(m.punch('a', p, 1000)).toBe(false);
    expect(m.players.a.stamina).toBe(100);
    expect(m.players.a.recentPunches).toEqual([]);
    expect(m.players.a.stats.thrown).toBe(0);
  });
});
