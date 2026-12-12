import { describe, expect, it } from 'vitest';
import { calibrate } from '../src/calibration';
import { createPunchDetector } from '../src/punch';
import { JOINTS, type PoseFrame } from '../src/pose';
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

describe('gerakan yang bukan pukulan di rekaman asli', () => {
  // Siku 90 derajat, pergelangan di titik gambar yang diberikan.
  const at = (t: number, ix: number, iy: number) => setJ(bentRight(neutral(t)), 'rWrist', { ix, iy });

  it('tangan yang lama menggantung lalu naik ke guard bukan uppercut', () => {
    const frames = [];
    for (let t = 0; t <= 1200; t += 50) frames.push(at(t, 0.6, 0.7));
    for (const [i, iy] of [0.6, 0.5, 0.42, 0.36, 0.32].entries()) frames.push(at(1250 + i * 50, 0.57, iy));
    frames.push(at(1500, 0.57, 0.32));
    expect(run(frames)).toEqual([]);
  });

  it('dari guard turun sebentar lalu naik: uppercut', () => {
    const frames = [at(0, 0.57, 0.32), at(50, 0.57, 0.32), at(150, 0.58, 0.5), at(250, 0.58, 0.66), at(330, 0.57, 0.45), at(380, 0.57, 0.34)];
    expect(run(frames).map((p) => p.kind)).toEqual(['uppercut']);
  });

  it('seluruh badan bergerak naik atau ke samping: tangan tidak memukul', () => {
    const shifted = (t: number, dx: number, dy: number) => {
      const f = at(t, 0.57, 0.36);
      for (const k of JOINTS) setJ(f, k, { ix: f.j[k].ix + dx, iy: f.j[k].iy + dy });
      return f;
    };
    expect(run([shifted(0, 0, 0.3), shifted(150, 0, 0)])).toEqual([]);
    expect(run([shifted(0, 0.3, 0), shifted(150, 0, 0)])).toEqual([]);
  });

  it('pemain mendekat dua kali lebih besar: geseran 1,35 S lama tidak cukup lagi', () => {
    const near = (t: number, wrist: number) =>
      setJ(setJ(at(t, wrist, 0.34), 'lShoulder', { ix: 0.3 }), 'rShoulder', { ix: 0.7 });
    expect(run([near(0, 0.75), near(100, 0.48)])).toEqual([]);
  });

  it('pergelangan tidak terlihat: posisinya tidak dipakai', () => {
    const end = setJ(at(100, 0.48, 0.33), 'rWrist', { v: 0.1 });
    expect(run([at(0, 0.75, 0.35), end])).toEqual([]);
  });
});
