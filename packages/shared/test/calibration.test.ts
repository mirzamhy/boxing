import { describe, expect, it } from 'vitest';
import { calibrate } from '../src/calibration';
import { neutral, setJ } from './helpers';

describe('calibrate', () => {
  it('menghitung ukuran badan dari pose siap', () => {
    const c = calibrate([neutral(0), neutral(33), neutral(66)]);
    expect(c.shoulderImg).toBeCloseTo(0.2, 6);
    expect(c.noseX).toBeCloseTo(0.5, 6);
    expect(c.noseY).toBeCloseTo(0.3, 6);
    expect(c.upperArm).toBeCloseTo(0.3, 6);
    expect(c.foreArm).toBeCloseTo(0.3, 6);
    expect(c.armLength).toBeCloseTo(0.6, 6);
  });

  it('mengabaikan frame dengan sendi yang tidak terlihat', () => {
    const bad = setJ(neutral(10), 'nose', { ix: 0.9, v: 0.2 });
    const c = calibrate([neutral(0), bad]);
    expect(c.noseX).toBeCloseTo(0.5, 6);
  });

  it('melempar error kalau tidak ada frame yang layak', () => {
    const bad = setJ(neutral(0), 'lWrist', { v: 0.1 });
    expect(() => calibrate([bad])).toThrow('NO_VALID_FRAMES');
    expect(() => calibrate([])).toThrow('NO_VALID_FRAMES');
  });
});
