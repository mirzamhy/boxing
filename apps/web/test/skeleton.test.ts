import { describe, expect, it } from 'vitest';
import { demoFrame } from '../src/camera/demo-source';
import { skeletonFromFrame, skeletonFromLandmarks } from '../src/game/skeleton';

describe('titik kerangka', () => {
  it('18 titik, dicerminkan, y dalam satuan lebar, leher di tengah bahu', () => {
    const img = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0.9 }));
    img[12] = { x: 0.4, y: 0.4, z: 0, visibility: 0.9 };
    img[11] = { x: 0.6, y: 0.4, z: 0, visibility: 0.3 };
    const p = skeletonFromLandmarks(img, 0.5);
    expect(p).toHaveLength(18);
    expect(p[2]).toEqual({ x: 0.6, y: 0.2, v: 0.9 });
    expect(p[1]!.x).toBeCloseTo(0.5, 9);
    expect(p[1]!.v).toBe(0.3);
  });

  it('kosong kalau tidak ada orang', () => {
    expect(skeletonFromLandmarks(undefined, 0.5)).toEqual([]);
  });

  it('dari 9 sendi: lengan kanan 2-3-4, lutut tidak terlihat', () => {
    const f = demoFrame(0);
    const p = skeletonFromFrame(f);
    expect(p[4]).toEqual({ x: f.j.rWrist.ix, y: f.j.rWrist.iy, v: 1 });
    expect(p[7]!.x).toBe(f.j.lWrist.ix);
    expect(p[9]!.v).toBe(0);
  });
});
