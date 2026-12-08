import { describe, expect, it } from 'vitest';
import { bodyView, headOffset, isGuard, isPlausible, isTracked } from '../src/body';
import { calibrate } from '../src/calibration';
import { neutral, setJ } from './helpers';

const c = calibrate([neutral()]);

describe('headOffset', () => {
  it('nol saat netral', () => {
    const h = headOffset(neutral(), c);
    expect(h.x).toBeCloseTo(0, 6);
    expect(h.y).toBeCloseTo(0, 6);
  });

  it('geser 0,12 ke kanan = 0,6 S', () => {
    const h = headOffset(setJ(neutral(), 'nose', { ix: 0.62 }), c);
    expect(h.x).toBeCloseTo(0.6, 6);
  });

  it('menunduk 0,16 = -0,8 S', () => {
    const h = headOffset(setJ(neutral(), 'nose', { iy: 0.46 }), c);
    expect(h.y).toBeCloseTo(-0.8, 6);
  });
});

describe('isGuard', () => {
  it('aktif pada pose siap', () => {
    expect(isGuard(neutral(), c)).toBe(true);
  });

  it('mati kalau satu tangan di bawah bahu', () => {
    expect(isGuard(setJ(neutral(), 'rWrist', { iy: 0.6 }), c)).toBe(false);
  });

  it('mati kalau satu tangan jauh dari hidung', () => {
    expect(isGuard(setJ(neutral(), 'rWrist', { ix: 0.9, iy: 0.3 }), c)).toBe(false);
  });
});

describe('bodyView', () => {
  it('menggabungkan kepala dan guard', () => {
    const v = bodyView(setJ(neutral(), 'nose', { ix: 0.62 }), c);
    expect(v.head.x).toBeCloseTo(0.6, 6);
    expect(v.guard).toBe(true);
  });
});

describe('isTracked', () => {
  it('true kalau hidung dan kedua bahu terlihat', () => {
    expect(isTracked(neutral())).toBe(true);
  });

  it('false kalau bahu tidak terlihat', () => {
    expect(isTracked(setJ(neutral(), 'lShoulder', { v: 0.3 }))).toBe(false);
  });
});

describe('isPlausible', () => {
  it('true untuk pose normal', () => {
    expect(isPlausible(neutral(), c)).toBe(true);
  });

  it('false kalau lengan atas lebih dari 1,5 kali kalibrasi', () => {
    expect(isPlausible(setJ(neutral(), 'lElbow', { wy: -0.3 }), c)).toBe(false);
  });
});
