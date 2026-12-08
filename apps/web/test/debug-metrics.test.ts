import { calibrate } from '@jotos/shared';
import { describe, expect, it } from 'vitest';
import { demoFrame } from '../src/camera/demo-source';
import { debugMetrics, formatMetrics } from '../src/game/debug-metrics';

describe('debugMetrics', () => {
  const c = calibrate([demoFrame(0)]);

  it('posisi siap', () => {
    const m = debugMetrics(demoFrame(0), c);
    expect(m.extL).toBeCloseTo(0.316, 3);
    expect(m.extR).toBeCloseTo(0.316, 3);
    expect(m.angleL).toBeCloseTo(36.87, 1);
    expect(m.angleR).toBeCloseTo(36.87, 1);
    expect(m.guard).toBe(true);
    expect(m.headX).toBeCloseTo(0, 6);
    expect(m.headY).toBeCloseTo(0, 6);
  });

  it('jab penuh dan slip', () => {
    expect(debugMetrics(demoFrame(4800), c).extR).toBeCloseTo(1, 6);
    expect(debugMetrics(demoFrame(5500), c).headX).toBeCloseTo(0.7, 6);
  });

  it('teks panel', () => {
    const text = formatMetrics(debugMetrics(demoFrame(0), c), 30);
    expect(text).toBe(
      ['fps      30', 'ext      L 0,32  R 0,32', 'siku     L 37°  R 37°', 'guard    ya', 'kepala   x 0,00  y 0,00'].join('\n'),
    );
  });
});
