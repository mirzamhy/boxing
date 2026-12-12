import { describe, expect, it } from 'vitest';
import { calibrate } from '../src/calibration';
import { createPunchDetector } from '../src/punch';
import type { PoseFrame } from '../src/pose';
import { neutral, setJ } from './helpers';

const c = calibrate([neutral()]);

// Tangan kanan maju ke kamera. ext = wz / 0,6 karena wx dan wy sama dengan bahu.
function rightAt(t: number, wz: number, extended = false): PoseFrame {
  const f = neutral(t);
  setJ(f, 'rWrist', { wx: 0.2, wy: 0.5, wz, ix: 0.6, iy: 0.38 });
  if (extended) setJ(f, 'rElbow', { wx: 0.2, wy: 0.5, wz: 0.3 });
  return f;
}

function run(frames: PoseFrame[]) {
  const d = createPunchDetector(c);
  return frames.map((f) => d.update(f));
}

describe('pukulan lurus', () => {
  it('tercatat saat ext naik dari guard ke lurus dalam 100 ms', () => {
    const out = run([neutral(0), rightAt(50, 0.36), rightAt(100, 0.6, true)]);
    expect(out[0]).toEqual([]);
    expect(out[1]).toEqual([]);
    expect(out[2]).toHaveLength(1);
    const p = out[2]![0]!;
    expect(p.hand).toBe('right');
    expect(p.kind).toBe('straight');
    expect(p.t).toBe(100);
    expect(p.power).toBe(1);
    expect(p.aimX).toBeCloseTo(0.5, 6);
    expect(p.aimY).toBeCloseTo(0.1, 6);
  });

  it('power mengikuti kecepatan: 0,316 ke 1,0 dalam 290 ms = 0,59', () => {
    const out = run([neutral(0), rightAt(150, 0.36), rightAt(290, 0.6, true)]);
    expect(out[2]![0]!.power).toBeCloseTo(0.59, 2);
  });

  it('tidak tercatat kalau terlalu lambat (awal di luar 300 ms)', () => {
    const out = run([neutral(0), rightAt(200, 0.48), rightAt(400, 0.6, true)]);
    expect(out.flat()).toEqual([]);
  });

  it('tidak tercatat kalau siku menekuk walau ext tinggi', () => {
    const f = rightAt(100, 0.6);
    setJ(f, 'rElbow', { wx: 0.45, wy: 0.5, wz: 0.3 });
    const out = run([neutral(0), f]);
    expect(out.flat()).toEqual([]);
  });

  it('satu pukulan yang ditahan hanya tercatat sekali', () => {
    const out = run([neutral(0), rightAt(100, 0.6, true), rightAt(150, 0.6, true)]);
    expect(out.flat()).toHaveLength(1);
  });

  it('pukulan kedua baru tercatat setelah tangan ditarik dan 250 ms lewat', () => {
    const out = run([
      neutral(0),
      rightAt(100, 0.6, true), // pukulan 1
      neutral(200),            // ditarik, tapi baru 100 ms
      rightAt(260, 0.6, true), // belum siap, tidak tercatat
      neutral(400),            // siap lagi
      rightAt(450, 0.36),
      rightAt(500, 0.6, true), // pukulan 2
    ]);
    expect(out.map((o) => o.length)).toEqual([0, 1, 0, 0, 0, 0, 1]);
  });

  it('pukulan cepat kedua tetap tercatat: awal tarikan saat jeda ikut riwayat', () => {
    const out = run([
      neutral(0),
      rightAt(100, 0.6, true), // pukulan 1
      neutral(200),            // ditarik saat jeda, ext 0,316
      rightAt(300, 0.3),       // ext 0,5
      rightAt(350, 0.42),      // ext 0,7: siap lagi (250 ms, <= 0,75)
      rightAt(400, 0.6, true), // pukulan 2, awal rendah di t=200 masih dalam 300 ms
    ]);
    expect(out.map((o) => o.length)).toEqual([0, 1, 0, 0, 0, 1]);
  });

  it('tangan kiri: aimX negatif di depan bahu kiri', () => {
    const f = neutral(100);
    setJ(f, 'lWrist', { wx: -0.2, wy: 0.5, wz: 0.6, ix: 0.4, iy: 0.38 });
    setJ(f, 'lElbow', { wx: -0.2, wy: 0.5, wz: 0.3 });
    const out = run([neutral(0), f]);
    expect(out[1]).toHaveLength(1);
    expect(out[1]![0]!.hand).toBe('left');
    expect(out[1]![0]!.kind).toBe('straight');
    expect(out[1]![0]!.aimX).toBeCloseTo(-0.5, 6);
  });

  it('guard yang terbaca ext 0,72 tetap bisa melepas pukulan lurus', () => {
    const out = run([rightAt(0, 0.43), rightAt(50, 0.5), rightAt(100, 0.6, true)]);
    expect(out[2]!.map((p) => p.kind)).toEqual(['straight']);
  });

  it('tangan diturunkan lurus ke bawah bukan pukulan', () => {
    const f = neutral(100);
    setJ(f, 'rElbow', { wx: 0.2, wy: 0.2, wz: 0 });
    setJ(f, 'rWrist', { wx: 0.2, wy: -0.1, wz: 0, iy: 0.7 });
    expect(run([neutral(0), f]).flat()).toEqual([]);
  });
});

describe('jab ke arah lensa (angka dari rekaman kamera asli)', () => {
  const S = 0.2;
  // Posisi siku dan pergelangan kanan terhadap bahu kanan dalam S; sudut siku dunia 90 derajat.
  const arm = (t: number, ex: number, ey: number, wx: number, wy: number): PoseFrame => {
    const f = neutral(t);
    const sh = f.j.rShoulder;
    setJ(f, 'rElbow', { ix: sh.ix + ex * S, iy: sh.iy - ey * S, wx: 0.2, wy: 0.3, wz: 0.12 });
    setJ(f, 'rWrist', { ix: sh.ix + wx * S, iy: sh.iy - wy * S, wx: 0.2, wy: 0.5, wz: 0.44 });
    return f;
  };
  const kinds = (frames: PoseFrame[]) => run(frames).flat().map((p) => p.kind);

  it('siku naik ke bahu dan kepalan tetap di sisinya: lurus, walau lengan terukur 73%', () => {
    expect(kinds([
      arm(0, 0.5, -0.89, -0.13, -0.27), arm(100, 0.46, -0.6, -0.2, 0.1),
      arm(150, 0.3, -0.35, -0.15, 0.33), arm(200, 0.22, -0.35, -0.05, 0.31),
    ])).toEqual(['straight']);
  });

  it('diam di guard dengan siku di bawah: tidak ada pukulan', () => {
    expect(kinds([arm(0, 0.4, -0.9, -0.1, 0.1), arm(100, 0.4, -0.75, -0.1, 0.15), arm(200, 0.4, -0.9, -0.1, 0.1)])).toEqual([]);
  });

  it('kepalan menyeberang ke sisi lain: bukan lurus', () => {
    expect(kinds([
      arm(0, 0.5, -0.8, 0.4, -0.5), arm(100, 0.3, -0.4, -0.2, 0), arm(200, 0, -0.3, -0.9, 0.3),
    ])).not.toContain('straight');
  });

  it('tangan satunya yang ikut bergerak di frame yang sama tidak dihitung', () => {
    const both = (t: number, wz: number, up: boolean) => {
      const f = rightAt(t, wz, up);
      setJ(f, 'lWrist', { wx: -0.2, wy: 0.5, wz, ix: 0.4, iy: 0.38 });
      if (up) setJ(f, 'lElbow', { wx: -0.2, wy: 0.5, wz: 0.3 });
      return f;
    };
    expect(run([neutral(0), both(100, 0.6, true)]).flat()).toHaveLength(1);
  });
});
