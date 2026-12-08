import { describe, expect, it } from 'vitest';
import { MP_INDEX, emptyFrame, toPoseFrame, type Landmark } from '../src/camera/landmarks';

function blank(): Landmark[] {
  return Array.from({ length: 33 }, () => ({ x: 0.3, y: 0.3, z: 0.3, visibility: 0.9 }));
}

describe('toPoseFrame', () => {
  it('memetakan indeks MediaPipe ke sendi Jotos', () => {
    expect(MP_INDEX).toEqual({
      nose: 0, lShoulder: 11, rShoulder: 12, lElbow: 13, rElbow: 14,
      lWrist: 15, rWrist: 16, lHip: 23, rHip: 24,
    });
  });

  it('membalik x gambar dan sumbu dunia', () => {
    const img = blank();
    const world = blank();
    img[11] = { x: 0.6, y: 0.4, z: 0.1, visibility: 0.8 };
    world[11] = { x: 0.2, y: -0.5, z: -0.1, visibility: 0.8 };
    const f = toPoseFrame(1234, img, world, 1);
    expect(f.t).toBe(1234);
    expect(f.j.lShoulder.ix).toBeCloseTo(0.4, 9);
    expect(f.j.lShoulder.iy).toBeCloseTo(0.4, 9);
    expect(f.j.lShoulder.wx).toBeCloseTo(-0.2, 9);
    expect(f.j.lShoulder.wy).toBeCloseTo(0.5, 9);
    expect(f.j.lShoulder.wz).toBeCloseTo(0.1, 9);
    expect(f.j.lShoulder.v).toBe(0.8);
  });

  it('visibility kosong dianggap 0', () => {
    const img = blank();
    img[0] = { x: 0.5, y: 0.3, z: 0.2 };
    expect(toPoseFrame(0, img, blank(), 1).j.nose.v).toBe(0);
  });

  it('y gambar dalam satuan lebar: dikali rasio tinggi/lebar', () => {
    const img = blank();
    img[0] = { x: 0.5, y: 0.5, z: 0, visibility: 1 };
    expect(toPoseFrame(0, img, blank(), 0.5625).j.nose.iy).toBeCloseTo(0.28125, 9);
  });

  it('tidak ada orang atau data kurang: frame kosong, bukan null', () => {
    const e = emptyFrame(7);
    expect(e.t).toBe(7);
    for (const k of Object.keys(e.j) as Array<keyof typeof e.j>) expect(e.j[k]).toEqual({ ix: 0, iy: 0, wx: 0, wy: 0, wz: 0, v: 0 });
    expect(toPoseFrame(7, undefined, blank(), 1)).toEqual(e);
    expect(toPoseFrame(7, blank(), undefined, 1)).toEqual(e);
    expect(toPoseFrame(7, blank().slice(0, 20), blank(), 1)).toEqual(e);
  });
});
