import { describe, expect, it } from 'vitest';
import { dist2, dist3, elbowAngle, JOINTS } from '../src/pose';
import { neutral, setJ } from './helpers';

describe('pose', () => {
  it('punya 9 sendi dengan urutan tetap', () => {
    expect(JOINTS).toEqual([
      'nose', 'lShoulder', 'rShoulder', 'lElbow', 'rElbow', 'lWrist', 'rWrist', 'lHip', 'rHip',
    ]);
  });

  it('dist2 memakai koordinat gambar', () => {
    const f = neutral();
    expect(dist2(f.j.lShoulder, f.j.rShoulder)).toBeCloseTo(0.2, 6);
  });

  it('dist3 memakai koordinat dunia', () => {
    const f = neutral();
    expect(dist3(f.j.rShoulder, f.j.rElbow)).toBeCloseTo(0.3, 6);
  });

  it('sudut siku pose guard sekitar 36,87 derajat', () => {
    expect(elbowAngle(neutral(), 'right')).toBeCloseTo(36.87, 1);
  });

  it('sudut siku lengan lurus 180 derajat', () => {
    const f = neutral();
    setJ(f, 'rElbow', { wx: 0.2, wy: 0.5, wz: 0.3 });
    setJ(f, 'rWrist', { wx: 0.2, wy: 0.5, wz: 0.6 });
    expect(elbowAngle(f, 'right')).toBeCloseTo(180, 4);
  });
});
