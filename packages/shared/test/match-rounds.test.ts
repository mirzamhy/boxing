import { describe, expect, it } from 'vitest';
import { Match, type Views } from '../src/match';
import type { PunchEvent } from '../src/punch';

const center = { head: { x: 0, y: 0 }, guard: false };
const guard = { head: { x: 0, y: 0 }, guard: true };
const views = (b = center, a = center): Views => ({ a, b });
const jab: PunchEvent = { hand: 'right', kind: 'straight', t: 0, power: 1, aimX: 0.5, aimY: 0.1 };

function knockDownB(): Match {
  const m = new Match(0);
  m.players.b.hp = 5;
  m.punch('a', jab, 1000);
  return m;
}

describe('knockdown', () => {
  it('HP 0 membuat pemain jatuh', () => {
    const m = knockDownB();
    const ev = m.tick(1150, views());
    expect(ev.map((e) => e.type)).toEqual(['hit', 'knockdown']);
    expect(ev[1]).toEqual({ type: 'knockdown', player: 'b', count: 1, t: 1150 });
    expect(m.players.b.hp).toBe(0);
    expect(m.players.b.down).not.toBeNull();
  });

  it('pukulan dari dan ke pemain yang jatuh ditolak', () => {
    const m = knockDownB();
    m.tick(1150, views());
    expect(m.punch('a', jab, 1200)).toBe(false);
    expect(m.punch('b', jab, 1200)).toBe(false);
  });

  it('bangun setelah guard ditahan 1,5 detik, HP jadi 35, waktu ronde berhenti selama jatuh', () => {
    const m = knockDownB();
    m.tick(1150, views());
    expect(m.tick(2000, views(guard))).toEqual([]);
    expect(m.tick(3500, views(guard))).toEqual([{ type: 'getup', player: 'b', t: 3500 }]);
    expect(m.players.b.hp).toBe(35);
    expect(m.players.b.down).toBeNull();
    expect(m.phaseEndsAt).toBe(90_000 + 850 + 1500);
  });

  it('guard terputus mengulang hitungan bangun', () => {
    const m = knockDownB();
    m.tick(1150, views());
    m.tick(2000, views(guard));
    m.tick(3000, views(center));
    expect(m.tick(3600, views(guard))).toEqual([]);
    expect(m.tick(5100, views(guard))).toEqual([{ type: 'getup', player: 'b', t: 5100 }]);
  });

  it('tidak bangun dalam 10 detik: KO', () => {
    const m = knockDownB();
    m.tick(1150, views());
    m.tick(5000, views());
    const ev = m.tick(11_150, views());
    expect(ev).toEqual([{ type: 'matchEnd', winner: 'a', method: 'ko', t: 11_150 }]);
    expect(m.phase).toBe('over');
    expect(m.tick(12_000, views())).toEqual([]);
  });

  it('jatuh ketiga kalinya: TKO', () => {
    const m = knockDownB();
    m.players.b.knockdowns = 2;
    const ev = m.tick(1150, views());
    expect(ev.map((e) => e.type)).toEqual(['hit', 'knockdown', 'matchEnd']);
    expect(ev[2]).toEqual({ type: 'matchEnd', winner: 'a', method: 'tko', t: 1150 });
  });

  it('knockdown pas di akhir ronde: ronde baru berakhir setelah pemain bangun', () => {
    const m = new Match(0);
    m.players.b.hp = 5;
    m.punch('a', jab, 89_900);
    expect(m.tick(90_050, views()).map((e) => e.type)).toEqual(['hit', 'knockdown']);
    expect(m.phase).toBe('round');
    expect(m.tick(91_000, views(guard))).toEqual([]);
    expect(m.tick(92_500, views(guard))).toEqual([
      { type: 'getup', player: 'b', t: 92_500 },
      { type: 'roundEnd', round: 1, t: 92_500 },
    ]);
    expect(m.players.b.hp).toBe(35);
  });

  it('pukulan yang masih di jalan dibuang saat lawan jatuh', () => {
    const m = knockDownB(); // b.hp 5, a memukul di 1000
    m.punch('a', jab, 1010);
    const ev = m.tick(1160, views());
    expect(ev.map((e) => e.type)).toEqual(['hit', 'knockdown']);
    expect(m.players.a.stats.landed).toBe(1);
  });
});

describe('ronde', () => {
  it('3 ronde 90 detik dengan istirahat 30 detik, lalu seri kalau skor sama', () => {
    const m = new Match(0);
    expect(m.tick(90_000, views())).toEqual([{ type: 'roundEnd', round: 1, t: 90_000 }]);
    expect(m.phase).toBe('rest');
    expect(m.punch('a', jab, 90_500)).toBe(false);
    expect(m.tick(120_000, views())).toEqual([{ type: 'roundStart', round: 2, t: 120_000 }]);
    expect(m.phase).toBe('round');
    expect(m.phaseEndsAt).toBe(210_000);
    m.tick(210_000, views());
    m.tick(240_000, views());
    expect(m.round).toBe(3);
    expect(m.tick(330_000, views())).toEqual([
      { type: 'roundEnd', round: 3, t: 330_000 },
      { type: 'matchEnd', winner: 'draw', method: 'points', t: 330_000 },
    ]);
  });

  it('stamina penuh lagi di awal ronde', () => {
    const m = new Match(0);
    m.tick(90_000, views());
    m.players.a.stamina = 10;
    m.players.a.lastPunchAt = 119_999;
    m.tick(120_000, views());
    expect(m.players.a.stamina).toBe(100);
  });

  it('menang angka untuk skor lebih besar', () => {
    const m = new Match(0);
    m.players.a.score = 10;
    m.players.b.score = 20.5;
    m.tick(90_000, views());
    m.tick(120_000, views());
    m.tick(210_000, views());
    m.tick(240_000, views());
    const ev = m.tick(330_000, views());
    expect(ev[1]).toEqual({ type: 'matchEnd', winner: 'b', method: 'points', t: 330_000 });
  });
});
