import { describe, expect, it } from 'vitest';
import { calibrate } from '../src/calibration';
import { createPlayerFeed } from '../src/feed';
import type { PoseFrame } from '../src/pose';
import { RULES } from '../src/rules';
import { JOINTS } from '../src/pose';
import { jab, neutral, setJ } from './helpers';

const c = calibrate([neutral()]);

function untracked(t: number): PoseFrame {
  const f = neutral(t);
  setJ(f, 'nose', { v: 0.2 });
  return f;
}

function empty(t: number): PoseFrame {
  const f = neutral(t);
  for (const k of JOINTS) setJ(f, k, { v: 0 });
  return f;
}

describe('createPlayerFeed', () => {
  it('frame kosong (tidak ada orang) terus-menerus: berhenti di batas jeda dan view null', () => {
    const feed = createPlayerFeed(c);
    feed.accept(neutral(0));
    let r = feed.accept(empty(100));
    for (let t = 200; t <= 5000; t += 100) r = feed.accept(empty(t));
    expect(r.untrackedMs).toBe(RULES.tracking.pauseAfterMs);
    expect(r.view).toBeNull();
  });

  it('frame dengan waktu NaN dibuang sebagai time', () => {
    const feed = createPlayerFeed(c);
    feed.accept(neutral(0));
    expect(feed.accept(neutral(Number.NaN)).dropped).toBe('time');
  });

  it('frame normal memberi view dan tidak dibuang', () => {
    const r = createPlayerFeed(c).accept(neutral(0));
    expect(r.dropped).toBeNull();
    expect(r.punches).toEqual([]);
    expect(r.untrackedMs).toBe(0);
    expect(r.view?.guard).toBe(true);
    expect(r.view?.head.x).toBeCloseTo(0, 6);
  });

  it('membuang frame yang waktunya mundur atau sama, view tetap yang terakhir', () => {
    const feed = createPlayerFeed(c);
    const first = feed.accept(neutral(100));
    const back = feed.accept(neutral(50));
    expect(back.dropped).toBe('time');
    expect(back.view).toEqual(first.view);
    expect(feed.accept(neutral(100)).dropped).toBe('time');
    expect(feed.accept(neutral(150)).dropped).toBeNull();
  });

  it('frame tidak terlacak: view null dan lama hilang dihitung', () => {
    const feed = createPlayerFeed(c);
    feed.accept(neutral(0));
    const a = feed.accept(untracked(100));
    expect(a.view).toBeNull();
    expect(a.dropped).toBeNull();
    expect(a.untrackedMs).toBe(100);
    const b = feed.accept(untracked(5000));
    expect(b.untrackedMs).toBe(RULES.tracking.pauseAfterMs);
    expect(feed.accept(neutral(5100)).untrackedMs).toBe(0);
  });

  it('frame yang mundur waktunya tidak mengubah lama hilang', () => {
    const feed = createPlayerFeed(c);
    feed.accept(neutral(0));
    feed.accept(untracked(300));
    expect(feed.accept(untracked(200)).untrackedMs).toBe(300);
  });

  it('belum pernah terlacak: lama hilang dihitung dari frame pertama', () => {
    const feed = createPlayerFeed(c);
    expect(feed.accept(untracked(1000)).untrackedMs).toBe(0);
    expect(feed.accept(untracked(1400)).untrackedMs).toBe(400);
  });

  it('frame tidak masuk akal dibuang tanpa pukulan, view tetap yang terakhir', () => {
    const feed = createPlayerFeed(c);
    const first = feed.accept(neutral(0));
    const f = neutral(33);
    setJ(f, 'rWrist', { wx: 0.2, wy: 0.44, wz: 0.9 }); // lengan bawah 0,93 m > 1,5 x 0,3 m
    const r = feed.accept(f);
    expect(r.dropped).toBe('implausible');
    expect(r.punches).toEqual([]);
    expect(r.view).toEqual(first.view);
    expect(r.untrackedMs).toBe(0);
  });

  it('frame sah diteruskan ke detektor: jab kanan tercatat', () => {
    const feed = createPlayerFeed(c);
    feed.accept(neutral(0));
    expect(feed.accept(jab(50, 0.36)).punches).toEqual([]);
    const r = feed.accept(jab(100, 0.6));
    expect(r.punches).toHaveLength(1);
    expect(r.punches[0]!.kind).toBe('straight');
    expect(r.punches[0]!.hand).toBe('right');
    expect(r.punches[0]!.aimX).toBeCloseTo(0.5, 6);
    expect(r.punches[0]!.aimY).toBeCloseTo(0.1, 6);
  });

  it('frame tidak terlacak tidak masuk detektor', () => {
    const feed = createPlayerFeed(c);
    feed.accept(neutral(0));
    feed.accept(jab(50, 0.36));
    const f = jab(100, 0.6);
    setJ(f, 'nose', { v: 0.1 });
    expect(feed.accept(f).punches).toEqual([]);
  });
});

describe('posisi netral mengikuti pemain (mekanik bagian 2.1)', () => {
  const shifted = (t: number, dx: number) => {
    const f = neutral(t);
    for (const k of JOINTS) setJ(f, k, { ix: f.j[k].ix + dx });
    return f;
  };

  it('pindah berdiri 1 S: awalnya slip, setelah 15 detik jadi netral baru', () => {
    const feed = createPlayerFeed(c);
    feed.accept(neutral(0));
    expect(feed.accept(shifted(33, 0.2)).view!.head.x).toBeGreaterThan(0.9);
    let r = feed.accept(shifted(66, 0.2));
    for (let t = 99; t <= 15_000; t += 33) r = feed.accept(shifted(t, 0.2));
    expect(Math.abs(r.view!.head.x)).toBeLessThan(0.1);
  });

  it('slip 0,8 S yang ditahan 1 detik tetap terbaca slip', () => {
    const feed = createPlayerFeed(c);
    feed.accept(neutral(0));
    let r = feed.accept(shifted(33, 0.16));
    for (let t = 66; t <= 1000; t += 33) r = feed.accept(shifted(t, 0.16));
    expect(r.view!.head.x).toBeGreaterThan(RULES.practice.slipX);
  });

  it('kalibrasi asli tidak ikut berubah', () => {
    const before = { ...c };
    const feed = createPlayerFeed(c);
    for (let t = 0; t <= 2000; t += 33) feed.accept(shifted(t, 0.2));
    expect(c).toEqual(before);
  });
});
