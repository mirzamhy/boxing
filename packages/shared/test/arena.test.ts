import { describe, expect, it } from 'vitest';
import { arenaIssue, createArena, createArenaWatch } from '../src/arena';
import { calibrate } from '../src/calibration';
import { createPlayerFeed } from '../src/feed';
import { JOINTS, type PoseFrame } from '../src/pose';
import { RULES } from '../src/rules';
import { jab, neutral, setJ } from './helpers';

// Pose netral: hidung di 0,5 dan S = 0,2. Arena 2 S ke tiap sisi = 0,1 sampai 0,9.
const c = calibrate([neutral()]);
const arena = createArena(c);

function moved(t: number, dx: number, scale = 1): PoseFrame {
  const f = neutral(t);
  for (const k of JOINTS) setJ(f, k, { ix: 0.5 + (f.j[k].ix - 0.5) * scale + dx });
  return f;
}

describe('batas arena', () => {
  it('2 S ke kiri dan kanan dari posisi kalibrasi', () => {
    expect(arena.left).toBeCloseTo(0.1, 6);
    expect(arena.right).toBeCloseTo(0.9, 6);
  });

  it('tidak pernah melewati tepi gambar', () => {
    const near = createArena({ ...c, shoulderImg: 0.3 });
    expect(near.left).toBe(RULES.arena.frameMargin);
    expect(near.right).toBe(1 - RULES.arena.frameMargin);
  });

  it('slip biasa masih di dalam, lewat 2 S di luar', () => {
    expect(arenaIssue(moved(0, 0.2), arena)).toBeNull();
    expect(arenaIssue(moved(0, 0.41), arena)).toBe('kanan');
    expect(arenaIssue(moved(0, -0.41), arena)).toBe('kiri');
  });

  it('terlalu dekat dan terlalu jauh dari lebar bahu', () => {
    expect(arenaIssue(moved(0, 0, 1.75), arena)).toBe('dekat');
    expect(arenaIssue(moved(0, 0, 0.45), arena)).toBe('jauh');
  });

  it('kepala terpotong di atas = terlalu dekat', () => {
    expect(arenaIssue(setJ(neutral(0), 'nose', { iy: 0.05 }), arena)).toBe('dekat');
  });

  it('baru dihitung keluar setelah masa tenggang, dan langsung selesai saat kembali', () => {
    const watch = createArenaWatch(arena);
    expect(watch(moved(0, 0.45))).toEqual({ issue: 'kanan', out: false });
    expect(watch(moved(RULES.arena.graceMs - 1, 0.45)).out).toBe(false);
    expect(watch(moved(RULES.arena.graceMs, 0.45)).out).toBe(true);
    expect(watch(moved(RULES.arena.graceMs + 33, 0))).toEqual({ issue: null, out: false });
  });
});

describe('akibat keluar arena di feed', () => {
  it('view kosong dan pukulan tidak dihitung', () => {
    const feed = createPlayerFeed(c);
    feed.accept(moved(0, 0.45));
    const r = feed.accept(moved(RULES.arena.graceMs, 0.45));
    expect(r.arena.out).toBe(true);
    expect(r.view).toBeNull();

    const shift = (f: PoseFrame) => {
      for (const k of JOINTS) setJ(f, k, { ix: f.j[k].ix + 0.45 });
      return f;
    };
    const t0 = RULES.arena.graceMs + 33;
    const punches = [shift(neutral(t0)), shift(jab(t0 + 100, 0.6))].flatMap((f) => feed.accept(f).punches);
    expect(punches).toEqual([]);
  });

  it('posisi netral tidak bisa dibawa lebih dari 1 S dari tengah arena', () => {
    const feed = createPlayerFeed(c);
    for (let t = 0; t <= 60_000; t += 33) feed.accept(moved(t, 0.35));
    expect(feed.calib.noseX).toBeCloseTo(0.5 + RULES.arena.neutralMax * 0.2, 2);
  });
});
