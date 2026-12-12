import { RULES, type BodyView, type PunchEvent, type PunchKind } from '@jotos/shared';
import { describe, expect, it } from 'vitest';
import { exampleSvg, moveAt } from '../src/game/figures';
import { GUARD_HOLD_MS, INCOMING_MS, LESSON, Lesson, PAUSE_MS, STUCK_MS, type LessonId } from '../src/game/lesson';

const view = (x = 0, y = 0, guard = false): BodyView => ({ guard, head: { x, y } }) as BodyView;
const punch = (kind: PunchKind): PunchEvent => ({ hand: 'right', kind, t: 0, power: 1, aimX: 0, aimY: 0 });

function at(id: LessonId): Lesson {
  const l = new Lesson(0);
  while (l.step.id !== id) l.skip(0);
  return l;
}

describe('pelajaran dasar', () => {
  it('guard harus ditahan 2 detik tanpa putus, lalu lanjut ke jab', () => {
    const l = new Lesson(0);
    expect(l.update(1900, [], view(0, 0, true), 0)).toEqual([]);
    l.update(1950, [], view(), 0);
    expect(l.holdMs).toBe(0);
    const t = 1950 + GUARD_HOLD_MS;
    expect(l.update(t, [], view(0, 0, true), 0).map((e) => e.type)).toEqual(['good', 'stepDone']);
    expect(l.update(t + PAUSE_MS - 1, [], view(), 0)).toEqual([]);
    expect(l.update(t + PAUSE_MS, [], view(), 0)).toMatchObject([{ type: 'step', step: { id: 'jab' } }]);
  });

  it('pukulan yang salah memberi petunjuk dan tidak dihitung', () => {
    const l = at('jab');
    const [e] = l.update(10, [punch('uppercut')], view(), 0.5);
    expect(e).toMatchObject({ type: 'hint', text: expect.stringContaining('Itu terbaca uppercut') });
    expect(l.done).toBe(0);
    for (const t of [20, 30, 40]) l.update(t, [punch('straight')], view(), 0.95);
    expect(l.done).toBe(3);
    expect(l.paused).toBe(true);
  });

  it('jab yang kurang lurus diberi tahu angkanya', () => {
    const l = at('jab');
    l.update(10, [], view(), 0.5);
    l.update(20, [], view(), 0.82);
    expect(l.update(30, [], view(), 0.6)).toEqual([
      { type: 'hint', text: 'Hampir. Lenganmu baru lurus 82%, perlu 90%.' },
    ]);
  });

  it('tarikan pulang setelah jab yang berhasil tidak dianggap jab kurang lurus', () => {
    const l = at('jab');
    l.update(10, [punch('straight')], view(), 0.95);
    for (const [i, ext] of [1, 0.86, 0.77, 0.5, 0.4].entries()) {
      expect(l.update(20 + i * 10, [], view(), ext)).toEqual([]);
    }
  });

  it('slip: sekali geser dihitung sekali, harus kembali ke tengah dulu', () => {
    const l = at('slipLeft');
    expect(l.update(10, [], view(-0.7), 0)).toMatchObject([{ type: 'good', done: 1 }]);
    expect(l.update(20, [], view(-0.8), 0)).toEqual([]);
    l.update(30, [], view(0), 0);
    expect(l.update(40, [], view(0.7), 0)).toMatchObject([{ type: 'hint' }]);
    l.update(50, [], view(0), 0);
    expect(l.update(60, [], view(-0.7), 0)).toMatchObject([{ type: 'good', done: 2 }, { type: 'stepDone' }]);
  });

  it('duck memakai batas yang sama dengan permainan', () => {
    const l = at('duck');
    expect(l.update(10, [], view(0, RULES.defense.duckY + 0.01), 0)).toEqual([]);
    expect(l.update(20, [], view(0, RULES.defense.duckY), 0)).toMatchObject([{ type: 'good' }]);
  });

  it('tahan pukulan: tanpa guard kena, dengan guard bar berkurang', () => {
    const l = at('block');
    l.update(0, [], view(), 0);
    expect(l.update(INCOMING_MS, [], view(), 0)).toMatchObject([{ type: 'hint' }]);
    expect(l.guard.value).toBe(RULES.guard.max);
    expect(l.update(2 * INCOMING_MS, [], view(0, 0, true), 0)).toMatchObject([{ type: 'good', done: 1 }]);
    expect(l.guard.value).toBe(RULES.guard.max - RULES.guard.cost.straight);
  });

  it('lama tidak berhasil: diberi bantuan', () => {
    const l = at('hook');
    expect(l.update(STUCK_MS - 1, [], view(), 0)).toEqual([]);
    expect(l.update(STUCK_MS, [], view(), 0)).toMatchObject([{ type: 'hint', text: expect.stringContaining('Lewati') }]);
    expect(l.update(STUCK_MS + 1, [], view(), 0)).toEqual([]);
  });

  it('melewati langkah terakhir mengakhiri pelajaran', () => {
    const l = at('block');
    expect(l.skip(0)).toEqual([{ type: 'finished' }]);
    expect(l.update(10, [punch('straight')], view(), 1)).toEqual([]);
  });
});

describe('contoh gerakan', () => {
  it('semua langkah punya animasi yang angkanya sah dan menyambung', () => {
    for (const { id } of LESSON) {
      for (let ms = 0; ms < 6000; ms += 50) expect(exampleSvg(id, ms), `${id} ${ms}`).not.toMatch(/NaN|undefined/);
    }
  });

  it('slip kiri adalah cermin slip kanan', () => {
    expect(moveAt('slipLeft', 1200).head[0]).toBeCloseTo(120 - moveAt('slipRight', 1200).head[0], 6);
  });
});
