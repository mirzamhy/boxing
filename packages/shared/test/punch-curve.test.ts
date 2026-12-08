import { describe, expect, it } from 'vitest';
import { calibrate } from '../src/calibration';
import { createPunchDetector } from '../src/punch';
import type { PoseFrame } from '../src/pose';
import { neutral, setJ } from './helpers';

const c = calibrate([neutral()]);

function run(frames: PoseFrame[]) {
  const d = createPunchDetector(c);
  return frames.map((f) => d.update(f)).flat();
}

// Siku kanan menekuk 90 derajat di depan badan: ext 0,707, sudut siku 90.
function bentRight(f: PoseFrame): PoseFrame {
  setJ(f, 'rElbow', { wx: 0.2, wy: 0.5, wz: 0.3 });
  setJ(f, 'rWrist', { wx: -0.1, wy: 0.5, wz: 0.3 });
  return f;
}

describe('hook', () => {
  it('tangan kanan menyapu ke kiri 1,35 S dalam 100 ms', () => {
    const start = setJ(neutral(0), 'rWrist', { ix: 0.75, iy: 0.35 });
    const end = bentRight(setJ(neutral(100), 'rWrist', { ix: 0.48, iy: 0.33 }));
    setJ(end, 'rWrist', { ix: 0.48, iy: 0.33 });
    const out = run([start, end]);
    expect(out).toHaveLength(1);
    expect(out[0]!.kind).toBe('hook');
    expect(out[0]!.hand).toBe('right');
    expect(out[0]!.power).toBe(1);
    expect(out[0]!.aimX).toBeCloseTo(-0.1, 6);
    expect(out[0]!.aimY).toBeCloseTo(0.35, 6);
  });

  it('tangan kanan bergerak ke luar (ke kanan) diabaikan', () => {
    const start = setJ(neutral(0), 'rWrist', { ix: 0.5, iy: 0.35 });
    const end = bentRight(neutral(100));
    setJ(end, 'rWrist', { ix: 0.8, iy: 0.36 });
    expect(run([start, end])).toEqual([]);
  });

  it('perpindahan di bawah 1,2 S diabaikan', () => {
    const start = setJ(neutral(0), 'rWrist', { ix: 0.70, iy: 0.35 });
    const end = bentRight(neutral(100));
    setJ(end, 'rWrist', { ix: 0.50, iy: 0.35 });
    expect(run([start, end])).toEqual([]);
  });
});

describe('uppercut', () => {
  it('tangan kanan naik 1,4 S dalam 120 ms', () => {
    const start = setJ(neutral(0), 'rWrist', { ix: 0.58, iy: 0.62 });
    const end = neutral(120);
    // Siku 90 derajat dengan pergelangan naik: ext 0,68.
    setJ(end, 'rElbow', { wx: 0.2, wy: 0.3, wz: 0.2 });
    setJ(end, 'rWrist', { wx: 0.2, wy: 0.51, wz: 0.41, ix: 0.56, iy: 0.34 });
    const out = run([start, end]);
    expect(out).toHaveLength(1);
    expect(out[0]!.kind).toBe('uppercut');
  });
});

describe('bukan pukulan', () => {
  it('RED: tangan turun dari guard tidak dihitung hook', () => {
    const end = bentRight(neutral(150));
    setJ(end, 'rWrist', { ix: 0.5, iy: 0.62 });
    expect(run([neutral(0), end])).toEqual([]);
  });

  it('RED: tarikan turun setelah uppercut tidak dihitung hook', () => {
    const start = setJ(neutral(0), 'rWrist', { ix: 0.58, iy: 0.62 });
    const up = neutral(120);
    setJ(up, 'rElbow', { wx: 0.2, wy: 0.3, wz: 0.2 });
    setJ(up, 'rWrist', { wx: 0.2, wy: 0.51, wz: 0.41, ix: 0.56, iy: 0.34 });
    const back1 = setJ(neutral(200), 'rWrist', { ix: 0.57, iy: 0.36 });
    const back2 = setJ(neutral(300), 'rWrist', { ix: 0.56, iy: 0.62 });
    const rearm = bentRight(neutral(370));
    setJ(rearm, 'rWrist', { ix: 0.55, iy: 0.62 });
    const out = run([start, up, back1, back2, rearm]);
    expect(out.map((p) => p.kind)).toEqual(['uppercut']);
  });

  it('RED: tangan naik kembali ke guard setelah hook tidak dihitung uppercut', () => {
    const start = setJ(neutral(0), 'rWrist', { ix: 0.75, iy: 0.35 });
    const hook = bentRight(neutral(100));
    setJ(hook, 'rWrist', { ix: 0.48, iy: 0.33 });
    const low = setJ(neutral(200), 'rWrist', { ix: 0.5, iy: 0.7 });
    const rearm = bentRight(neutral(360));
    setJ(rearm, 'rWrist', { ix: 0.56, iy: 0.4 });
    const out = run([start, hook, low, rearm]);
    expect(out.map((p) => p.kind)).toEqual(['hook']);
  });

  it('siku di luar 60-140 derajat tidak dihitung hook', () => {
    const start = setJ(neutral(0), 'rWrist', { ix: 0.75, iy: 0.35 });
    const end = setJ(neutral(100), 'rWrist', { ix: 0.48, iy: 0.33 }); // siku pose guard ~36,87 derajat
    expect(run([start, end])).toEqual([]);
  });
});

describe('hook kiri', () => {
  it('tangan kiri menyapu ke kanan 1,35 S', () => {
    const start = setJ(neutral(0), 'lWrist', { ix: 0.25, iy: 0.35 });
    const end = neutral(100);
    setJ(end, 'lElbow', { wx: -0.2, wy: 0.5, wz: 0.3 });
    setJ(end, 'lWrist', { wx: 0.1, wy: 0.5, wz: 0.3, ix: 0.52, iy: 0.33 });
    const out = run([start, end]);
    expect(out).toHaveLength(1);
    expect(out[0]!.hand).toBe('left');
    expect(out[0]!.kind).toBe('hook');
    expect(out[0]!.aimX).toBeCloseTo(0.1, 6);
  });
});
