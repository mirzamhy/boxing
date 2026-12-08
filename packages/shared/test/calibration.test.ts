import { describe, expect, it } from 'vitest';
import { calibrate, isValidCalibration } from '../src/calibration';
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

  it('rata-rata beberapa frame', () => {
    const c = calibrate([neutral(0), setJ(neutral(33), 'nose', { ix: 0.6 })]);
    expect(c.noseX).toBeCloseTo(0.55, 6);
  });

  it('menolak badan degenerate: kedua bahu di titik gambar yang sama', () => {
    const f = setJ(setJ(neutral(0), 'lShoulder', { ix: 0.5, iy: 0.4 }), 'rShoulder', { ix: 0.5, iy: 0.4 });
    expect(() => calibrate([f])).toThrow('BAD_CALIBRATION');
  });

  it('menolak segmen lengan 0,8 m', () => {
    const f = setJ(neutral(0), 'lElbow', { wy: -0.3 });
    expect(() => calibrate([f])).toThrow('BAD_CALIBRATION');
  });

  it('isValidCalibration', () => {
    const c = calibrate([neutral()]);
    expect(isValidCalibration(c)).toBe(true);
    expect(isValidCalibration({ ...c, shoulderImg: 0 })).toBe(false);
    expect(isValidCalibration({ ...c, armLength: NaN, upperArm: NaN })).toBe(false);
  });
});
