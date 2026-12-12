import { describe, expect, it } from 'vitest';
import { isGuard, isTracked } from '../src/body';
import { calibrate } from '../src/calibration';
import { resolvePunch } from '../src/resolve';
import { RULES } from '../src/rules';
import { neutral, setJ } from './helpers';

const open = { head: { x: 0, y: 0 }, guard: false };
const c = calibrate([neutral()]);

describe('batas penilaian kena (mekanik bagian 5)', () => {
  it('lajur kepala: |aimX + headX| = 0,6 masih kena, 0,61 meleset', () => {
    expect(resolvePunch({ aimX: 0.6, aimY: 0 }, open).result).toBe('hit');
    expect(resolvePunch({ aimX: -0.6, aimY: 0 }, open).result).toBe('hit');
    expect(resolvePunch({ aimX: 0.61, aimY: 0 }, open).result).toBe('miss');
  });

  it('lajur badan: |aimX| = 1,2 masih kena, 1,21 meleset', () => {
    expect(resolvePunch({ aimX: 1.2, aimY: -1 }, open).result).toBe('hit');
    expect(resolvePunch({ aimX: -1.2, aimY: -1 }, open).result).toBe('hit');
    expect(resolvePunch({ aimX: 1.21, aimY: -1 }, open).result).toBe('miss');
  });

  it('zona: aimY = −0,3 masih kepala, −0,31 sudah badan', () => {
    expect(resolvePunch({ aimX: 0, aimY: -0.3 }, open).zone).toBe('head');
    expect(resolvePunch({ aimX: 0, aimY: -0.31 }, open).zone).toBe('body');
  });

  it('duck: kepala y = −0,6 sudah lolos, −0,59 masih kena', () => {
    expect(resolvePunch({ aimX: 0, aimY: 0 }, { head: { x: 0, y: -0.6 }, guard: false }).result).toBe('miss');
    expect(resolvePunch({ aimX: 0, aimY: 0 }, { head: { x: 0, y: -0.59 }, guard: false }).result).toBe('hit');
  });
});

describe('batas bertahan dan pelacakan (mekanik bagian 3 dan 10)', () => {
  function wristsAt(sNose: number) {
    const f = neutral();
    const d = sNose * c.shoulderImg;
    setJ(f, 'lWrist', { ix: 0.5 - d, iy: 0.3 });
    setJ(f, 'rWrist', { ix: 0.5 + d, iy: 0.3 });
    return f;
  }

  it('guard: pergelangan 0,85 S dari hidung masih guard, 0,95 S tidak', () => {
    expect(isGuard(wristsAt(0.85), c)).toBe(true);
    expect(isGuard(wristsAt(0.95), c)).toBe(false);
  });

  it('terlacak: v = 0,5 masih terlacak, 0,49 tidak', () => {
    const a = neutral();
    setJ(a, 'nose', { v: 0.5 });
    expect(isTracked(a)).toBe(true);
    const b = neutral();
    setJ(b, 'nose', { v: 0.49 });
    expect(isTracked(b)).toBe(false);
    const d = neutral();
    setJ(d, 'lShoulder', { v: 0.49 });
    expect(isTracked(d)).toBe(false);
  });
});

describe('RULES sama dengan mekanik bagian 2, 10, 11', () => {
  it('kalibrasi ditahan 3 detik', () => {
    expect(RULES.calib.holdMs).toBe(3000);
  });

  it('jeda 5 detik, kalah setelah 30 detik', () => {
    expect(RULES.tracking).toEqual({ pauseAfterMs: 5000, forfeitAfterMs: 30_000 });
  });

  it('angka latihan', () => {
    expect(RULES.practice).toEqual({
      sessionMs: 60_000,
      targetLifeMs: 1200,
      targetGapMs: 300,
      hitPoints: 10,
      speedBonusMax: 5,
      targetRadius: 0.5,
      headY: 0.3,
      bodyY: -0.8,
      laneX: 0.6,
      dodgeMinMs: 8000,
      dodgeMaxMs: 12_000,
      dodgeWindowMs: 1000,
      dodgeOk: 15,
      dodgeFail: -10,
      slipX: 0.6,
      comboAfterDodgeMs: 2500,
      comboLeadMs: 1000,
      comboGapMs: 450,
      comboMin: 4,
      comboMax: 6,
      comboPower: 0.75,
      comboAimY: 0.3,
      blockOk: 3,
      evadeOk: 5,
      comboHit: -5,
    });
  });
});
