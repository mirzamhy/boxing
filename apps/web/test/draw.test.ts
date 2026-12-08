import { calibrate } from '@jotos/shared';
import { describe, expect, it } from 'vitest';
import { demoFrame } from '../src/camera/demo-source';
import { targetPoint } from '../src/game/draw';

describe('targetPoint', () => {
  const f = demoFrame(0);
  const c = calibrate([f]);

  it('lajur kanan kepala: 0,6 S ke kanan, 0,3 S di atas garis bahu', () => {
    const p = targetPoint(f, c, 0.6, 0.3);
    expect(p.ix).toBeCloseTo(0.62, 6);
    // bahu iy = 0,4 x 9/16 = 0,225; 0,3 S = 0,06
    expect(p.iy).toBeCloseTo(0.165, 6);
  });

  it('badan tengah: 0,8 S di bawah garis bahu', () => {
    const p = targetPoint(f, c, 0, -0.8);
    expect(p.ix).toBeCloseTo(0.5, 6);
    expect(p.iy).toBeCloseTo(0.385, 6);
  });
});
