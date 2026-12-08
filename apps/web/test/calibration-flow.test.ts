import type { PoseFrame } from '@jotos/shared';
import { describe, expect, it } from 'vitest';
import { demoFrame } from '../src/camera/demo-source';
import { CALIB_TEXT, createCalibrationFlow, guardPose } from '../src/game/calibration-flow';

function ready(t: number): PoseFrame {
  return { ...demoFrame(0), t };
}

function edit(f: PoseFrame, fn: (f: PoseFrame) => void): PoseFrame {
  const g: PoseFrame = { t: f.t, j: structuredClone(f.j) };
  fn(g);
  return g;
}

const handsDown = (t: number) => edit(ready(t), (f) => { f.j.lWrist.iy = f.j.lShoulder.iy + 0.1; f.j.rWrist.iy = f.j.rShoulder.iy + 0.1; });
const badArms = (t: number) => edit(ready(t), (f) => { f.j.lElbow.wy = -0.1; f.j.rElbow.wy = -0.1; });

describe('guardPose', () => {
  it('posisi siap = guard, tangan turun = bukan', () => {
    expect(guardPose(ready(0))).toBe(true);
    expect(guardPose(handsDown(0))).toBe(false);
  });
});

describe('createCalibrationFlow', () => {
  it('tanpa orang atau sendi kurang: minta mundur', () => {
    const flow = createCalibrationFlow();
    expect(flow.update(null)).toEqual({ step: 'need-body', progress: 0, message: CALIB_TEXT['need-body'], calib: null });
    const s = flow.update(edit(ready(0), (f) => { f.j.lHip.v = 0.3; }));
    expect(s.step).toBe('need-body');
  });

  it('badan terlalu kecil: minta maju', () => {
    const flow = createCalibrationFlow();
    const s = flow.update(edit(ready(0), (f) => { f.j.lShoulder.ix = 0.49; f.j.rShoulder.ix = 0.51; }));
    expect(s.step).toBe('too-far');
    expect(s.message).toBe(CALIB_TEXT['too-far']);
  });

  it('tangan belum di depan dagu: minta guard', () => {
    expect(createCalibrationFlow().update(handsDown(0)).step).toBe('need-guard');
  });

  it('tahan 3 detik lalu selesai dengan hasil kalibrasi', () => {
    const flow = createCalibrationFlow();
    let last = flow.update(ready(0));
    expect(last).toMatchObject({ step: 'holding', progress: 0, message: CALIB_TEXT.holding });
    for (let t = 100; t < 3000; t += 100) {
      last = flow.update(ready(t));
      if (t === 1500) expect(last.progress).toBeCloseTo(0.5, 9);
    }
    expect(last.step).toBe('holding');
    last = flow.update(ready(3000));
    expect(last.step).toBe('done');
    expect(last.progress).toBe(1);
    expect(last.calib?.shoulderImg).toBeCloseTo(0.2, 6);
    expect(flow.update(null).step).toBe('done');
  });

  it('guard lepas di tengah: hitungan mulai dari nol', () => {
    const flow = createCalibrationFlow();
    for (let t = 0; t <= 1500; t += 100) flow.update(ready(t));
    expect(flow.update(handsDown(1600)).step).toBe('need-guard');
    expect(flow.update(ready(1700))).toMatchObject({ step: 'holding', progress: 0 });
    expect(flow.update(ready(4600)).step).toBe('holding');
    expect(flow.update(ready(4700)).step).toBe('done');
  });

  it('demo bisa kalibrasi kapan saja, juga mulai dari detik 5 (saat ada slip)', () => {
    const flow = createCalibrationFlow();
    let last = flow.update(demoFrame(5000));
    for (let t = 5000; t <= 9000 && last.step !== 'done'; t += 33) last = flow.update(demoFrame(t));
    expect(last.step).toBe('done');
  });

  it('hasil kalibrasi tidak sah: ulang dan tampilkan pesan 2 detik', () => {
    const flow = createCalibrationFlow();
    for (let t = 0; t < 3000; t += 100) flow.update(badArms(t));
    expect(flow.update(badArms(3000))).toEqual({ step: 'need-guard', progress: 0, message: CALIB_TEXT.retry, calib: null });
    expect(flow.update(badArms(3100))).toMatchObject({ step: 'holding', progress: 0, message: CALIB_TEXT.retry });
    expect(flow.update(badArms(5200))).toMatchObject({ step: 'holding', message: CALIB_TEXT.holding });
  });
});
