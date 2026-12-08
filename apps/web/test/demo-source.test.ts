import { calibrate, createPlayerFeed, isValidCalibration, type PunchEvent } from '@jotos/shared';
import { describe, expect, it } from 'vitest';
import { createDemoSource, demoFrame } from '../src/camera/demo-source';
import { guardPose } from '../src/game/calibration-flow';

describe('sumber demo', () => {
  const c = calibrate([demoFrame(0)]);

  it('frame awal bisa dipakai kalibrasi', () => {
    expect(isValidCalibration(c)).toBe(true);
    expect(c.shoulderImg).toBeCloseTo(0.2, 6);
  });

  it('menghasilkan tepat satu jab kanan per siklus setelah 4 detik', () => {
    const feed = createPlayerFeed(c);
    const punches: PunchEvent[] = [];
    let dropped = 0;
    for (let t = 0; t <= 10_000; t += 33) {
      const r = feed.accept(demoFrame(t));
      punches.push(...r.punches);
      if (r.dropped) dropped++;
    }
    expect(dropped).toBe(0);
    expect(punches.map((p) => [p.hand, p.kind])).toEqual([
      ['right', 'straight'],
      ['right', 'straight'],
      ['right', 'straight'],
    ]);
    expect(punches.map((p) => Math.floor((p.t - 4000) / 2000))).toEqual([0, 1, 2]);
  });

  it('slip ke kanan 0,7 S di tengah siklus', () => {
    const feed = createPlayerFeed(c);
    const view = feed.accept(demoFrame(5500)).view!;
    expect(view.head.x).toBeCloseTo(0.7, 6);
  });

  it('guard terjaga di setiap saat, termasuk saat slip dan jab', () => {
    for (let t = 0; t <= 10_000; t += 10) expect(guardPose(demoFrame(t)), `t=${t}`).toBe(true);
  });

  it('createDemoSource memakai waktu panggilan pertama sebagai nol', () => {
    const s = createDemoSource();
    expect(s.next(1000)!.t).toBe(1000);
    const f = s.next(6500)!;
    expect(f.t).toBe(6500);
    expect(f.j.nose.ix).toBeCloseTo(demoFrame(5500).j.nose.ix, 9);
  });
});
