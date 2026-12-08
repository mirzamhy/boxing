import { describe, expect, it } from 'vitest';
import { MP_INDEX, toPoseFrame, type Landmark } from '../src/camera/landmarks';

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
    const f = toPoseFrame(1234, img, world)!;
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
    expect(toPoseFrame(0, img, blank())!.j.nose.v).toBe(0);
  });

  it('null kalau tidak ada orang atau data kurang', () => {
    expect(toPoseFrame(0, undefined, blank())).toBeNull();
    expect(toPoseFrame(0, blank(), undefined)).toBeNull();
    expect(toPoseFrame(0, blank().slice(0, 20), blank())).toBeNull();
  });
});
