import type { BodyView, PunchEvent } from '@jotos/shared';
import { describe, expect, it } from 'vitest';
import {
  Practice, dodged, pick, speedBonus, targetHit, type PracticeEvent,
} from '../src/game/practice-engine';

const rng0 = () => 0;
const view = (x: number, y = 0): BodyView => ({ head: { x, y }, guard: false });
const punch = (o: Partial<PunchEvent> = {}): PunchEvent => ({
  hand: 'right', kind: 'straight', t: 0, power: 1, aimX: -0.5, aimY: 0.1, ...o,
});
const only = <T extends PracticeEvent['type']>(ev: PracticeEvent[], type: T) =>
  ev.filter((e): e is Extract<PracticeEvent, { type: T }> => e.type === type);

describe('fungsi bantu', () => {
  it('pick memilih sesuai rng dan tidak keluar daftar', () => {
    expect(pick(['a', 'b', 'c'], () => 0)).toBe('a');
    expect(pick(['a', 'b', 'c'], () => 0.5)).toBe('b');
    expect(pick(['a', 'b', 'c'], () => 1)).toBe('c');
  });

  it('bonus kecepatan', () => {
    expect(speedBonus(0)).toBe(5);
    expect(speedBonus(300)).toBe(4);
    expect(speedBonus(600)).toBe(3);
    expect(speedBonus(1200)).toBe(0);
    expect(speedBonus(1500)).toBe(0);
  });

  it('target lurus butuh jenis, zona, dan lajur', () => {
    const tg = { kind: 'straight', zone: 'head', x: -0.6 } as const;
    expect(targetHit(tg, punch({ aimX: -0.5 }))).toBe(true);
    expect(targetHit(tg, punch({ aimX: -1.0 }))).toBe(true);
    expect(targetHit(tg, punch({ aimX: 0.2 }))).toBe(false);
    expect(targetHit(tg, punch({ aimY: -0.5 }))).toBe(false);
    expect(targetHit(tg, punch({ kind: 'hook' }))).toBe(false);
  });

  it('hook dan uppercut cukup jenis dan zona', () => {
    expect(targetHit({ kind: 'hook', zone: 'head', x: 0 }, punch({ kind: 'hook', aimX: 1.0, aimY: 0 }))).toBe(true);
    expect(targetHit({ kind: 'hook', zone: 'body', x: 0 }, punch({ kind: 'hook', aimX: -1.0, aimY: -0.5 }))).toBe(true);
    expect(targetHit({ kind: 'hook', zone: 'head', x: 0 }, punch({ kind: 'hook', aimY: -0.5 }))).toBe(false);
    expect(targetHit({ kind: 'uppercut', zone: 'head', x: 0 }, punch({ kind: 'uppercut', aimX: 0.9, aimY: 0.2 }))).toBe(true);
  });

  it('menghindar per arah', () => {
    expect(dodged('kiri', view(0.6))).toBe(true);
    expect(dodged('kiri', view(-0.7))).toBe(false);
    expect(dodged('kanan', view(-0.6))).toBe(true);
    expect(dodged('kanan', view(0.7))).toBe(false);
    expect(dodged('atas', view(0.6))).toBe(true);
    expect(dodged('atas', view(-0.6))).toBe(true);
    expect(dodged('atas', view(0.3))).toBe(false);
    expect(dodged('kiri', view(0, -0.6))).toBe(true);
    expect(dodged('atas', view(0, -0.59))).toBe(false);
    expect(dodged('kanan', null)).toBe(false);
  });
});

describe('Practice: target', () => {
  it('target pertama muncul 300 ms setelah mulai', () => {
    const p = new Practice(0, rng0);
    expect(p.update(0, [], null)).toEqual([]);
    expect(p.update(300, [], null)).toEqual([
      {
        type: 'target',
        target: { id: 1, kind: 'straight', zone: 'head', lane: 'kiri', x: -0.6, y: 0.3, shownAt: 300, endsAt: 1500 },
      },
    ]);
  });

  it('kena 300 ms setelah muncul: 14 poin, target berikutnya 300 ms kemudian', () => {
    const p = new Practice(0, rng0);
    p.update(300, [], null);
    const ev = p.update(600, [punch({ t: 600 })], null);
    expect(only(ev, 'hit')).toHaveLength(1);
    expect(only(ev, 'hit')[0]).toMatchObject({ points: 14, reactionMs: 300 });
    expect(p.score).toBe(14);
    expect(p.target).toBeNull();
    expect(p.update(899, [], null)).toEqual([]);
    expect(only(p.update(900, [], null), 'target')[0]!.target).toMatchObject({ id: 2, shownAt: 900 });
  });

  it('pukulan yang salah tidak mengenai target', () => {
    const p = new Practice(0, rng0);
    p.update(300, [], null);
    const ev = p.update(600, [punch({ t: 600, kind: 'hook' }), punch({ t: 600, aimX: 0.2 })], null);
    expect(only(ev, 'hit')).toEqual([]);
    expect(p.score).toBe(0);
    expect(p.target?.id).toBe(1);
  });

  it('target hilang setelah 1,2 detik, berikutnya 300 ms kemudian', () => {
    const p = new Practice(0, rng0);
    p.update(300, [], null);
    expect(p.update(1499, [], null)).toEqual([]);
    expect(only(p.update(1500, [], null), 'expired')).toHaveLength(1);
    expect(p.update(1799, [], null)).toEqual([]);
    expect(only(p.update(1800, [], null), 'target')[0]!.target.id).toBe(2);
  });
});

describe('Practice: Hindari!', () => {
  function cueAt8000(v: BodyView | null) {
    const p = new Practice(0, rng0);
    const cue = only(p.update(8000, [], null), 'cue');
    expect(cue).toEqual([{ type: 'cue', cue: { from: 'kiri', at: 8000, judgeAt: 8600 } }]);
    expect(only(p.update(8599, [], v), 'dodge')).toEqual([]);
    return { p, dodge: only(p.update(8600, [], v), 'dodge') };
  }

  it('slip ke kanan saat pukulan dari kiri: +15', () => {
    const { p, dodge } = cueAt8000(view(0.7));
    expect(dodge).toEqual([{ type: 'dodge', cue: { from: 'kiri', at: 8000, judgeAt: 8600 }, ok: true, points: 15 }]);
    expect(p.score).toBe(15);
  });

  it('diam di tengah: −10', () => {
    const { p, dodge } = cueAt8000(view(0));
    expect(dodge[0]).toMatchObject({ ok: false, points: -10 });
    expect(p.score).toBe(-10);
  });

  it('tidak terlacak saat dinilai: gagal', () => {
    expect(cueAt8000(null).dodge[0]).toMatchObject({ ok: false });
  });

  it('jeda 11,96 detik: hanya 4 tanda dalam 60 detik', () => {
    const p = new Practice(0, () => 0.99);
    const all: PracticeEvent[] = [];
    for (let t = 0; t <= 60_000; t += 100) all.push(...p.update(t, [], null));
    expect(only(all, 'cue').map((e) => e.cue.at)).toEqual([12_000, 24_000, 36_000, 48_000]);
  });
});

describe('Practice: akhir sesi', () => {
  it('selesai di 60 detik, setelah itu diam', () => {
    const p = new Practice(1000, rng0);
    expect(only(p.update(60_999, [], null), 'done')).toEqual([]);
    const ev = p.update(61_000, [], null);
    expect(ev.at(-1)?.type).toBe('done');
    expect(p.phase).toBe('done');
    expect(p.target).toBeNull();
    expect(p.update(62_000, [punch({ t: 62_000 })], null)).toEqual([]);
  });

  it('statistik', () => {
    const p = new Practice(0, rng0);
    p.update(300, [], null);
    p.update(600, [punch({ t: 600 })], null);
    p.update(1000, [punch({ t: 1000, kind: 'hook' })], null);
    expect(p.stats()).toEqual({
      score: 14,
      targets: 2,
      hits: 1,
      thrown: 2,
      accuracy: 0.5,
      avgReactionMs: 300,
      punchesPerMin: 2,
      dodges: 0,
      dodgesOk: 0,
    });
  });
});

describe('Practice: tanda menghindar di akhir sesi', () => {
  it('tanda yang jatuh tempo 59.500 tidak dikeluarkan karena penilaiannya lewat akhir sesi', () => {
    // rng tetap 0,5 → jeda tanda = 8000 + 0,5 x 4000 = 10.000 ms.
    // Update sengaja dipanggil terlambat (19.500, lalu tiap +10.000) supaya tanda ke-5
    // jatuh tempo tepat di 59.500; 59.500 + 600 > 60.000.
    const p = new Practice(0, () => 0.5);
    const cues: number[] = [];
    const run = (t: number) => { for (const e of only(p.update(t, [], null), 'cue')) cues.push(e.cue.at); };
    for (const t of [0, 19_500, 20_100, 29_500, 30_100, 39_500, 40_100, 49_500, 50_100]) run(t);
    expect(cues).toEqual([19_500, 29_500, 39_500, 49_500]);
    for (let t = 59_500; t <= 60_000; t += 100) run(t);
    expect(cues).toEqual([19_500, 29_500, 39_500, 49_500]);
    expect(p.phase).toBe('done');
  });
});
